import {
  BadRequestException,
  Body,
  ConflictException,
  Controller,
  Delete,
  ForbiddenException,
  Get,
  Inject,
  NotFoundException,
  Param,
  Patch,
  Post,
  Req,
  ServiceUnavailableException,
} from '@nestjs/common'
import type { Request } from 'express'
import {
  bankAccountErrors,
  findBank,
  minimumGatewayToman,
  normalizeCardNumber,
  normalizeIban,
  walletMaxAmount,
  type AdminWallet,
  type BankAccount,
  type PaymentLink,
  type SalonWallet,
  type WalletAttachment,
  type Withdrawal,
} from '../../../packages/contracts/index.js'
import { Access, paymentOrigin } from './access.js'
import { Database, type Query } from './database.js'
import { production } from './env.js'
import { lockedSalon } from './subscriptions.js'
import { field, id, unique, type Fields } from './validation.js'
import { walletFile } from './wallet-file.js'
import { balanceColumns, moveFunds, walletBalance, walletDepositDescription } from './wallet-ledger.js'

const missing = () => new NotFoundException('موردی با این مشخصات پیدا نشد.')
const repeated = () => new ConflictException('این شناسه قبلاً برای درخواست دیگری استفاده شده است.')
const requestKey = (data: Fields) => id(field(data.requestId, 'شناسهٔ درخواست', 36, 36))
const entries = `SELECT id,salon_id AS "salonId",kind,amount::float8 AS amount,
  CASE WHEN kind='deposit' THEN '${walletDepositDescription}' ELSE description END AS description,
  reference_id AS "referenceId",ref_id AS "refId",created_at AS "createdAt" FROM wallet_entries`
const accountFields = 'id,bank,holder,iban,card_last4 AS "cardLast4"'
const withdrawals = `SELECT w.id,w.salon_id AS "salonId",w.amount::float8 AS amount,w.status,w.reason,
  w.file_name AS "fileName",w.created_at AS "createdAt",w.updated_at AS "updatedAt",
  json_build_object('id',a.id,'bank',a.bank,'holder',a.holder,'iban',a.iban,'cardLast4',a.card_last4) AS account
  FROM wallet_withdrawals w JOIN bank_accounts a ON w.account_id=a.id AND w.salon_id=a.salon_id`

function amount(value: unknown, minimum = 1) {
  if (typeof value !== 'number' || !Number.isSafeInteger(value) || value < minimum || value > walletMaxAmount)
    throw new BadRequestException('مبلغ را به تومان و در بازهٔ مجاز وارد کنید.')
  return value
}

async function snapshot(q: Query, salonId: string, origin: string): Promise<SalonWallet> {
  const links = await q<Omit<PaymentLink, 'url'>>(
    `SELECT id,amount::float8 AS amount,description,
    ref_id AS "refId",created_at AS "createdAt" FROM payment_links WHERE salon_id=$1 ORDER BY created_at DESC`,
    [salonId],
  )
  return {
    ...(await walletBalance(q, salonId)),
    accounts: await q(
      `SELECT ${accountFields} FROM bank_accounts WHERE salon_id=$1 AND removed_at IS NULL ORDER BY created_at DESC`,
      [salonId],
    ),
    withdrawals: await q(withdrawals + ' WHERE w.salon_id=$1 ORDER BY w.created_at DESC', [salonId]),
    entries: await q(entries + ' WHERE salon_id=$1 ORDER BY created_at DESC', [salonId]),
    links: links.map((link) => ({ ...link, url: origin + '/pay/' + link.id })),
    gatewayAvailable: !production,
  }
}

// The salon lock serializes changes with new withdrawals and settlement. Historical
// payouts always reference the original row, even when the owner edits a destination.
async function retireAccount(q: Query, salonId: string, accountId: string) {
  const values = [salonId, id(accountId)]
  const [pending] = await q(
    `SELECT 1 FROM wallet_withdrawals WHERE salon_id=$1 AND account_id=$2
     AND status IN ('requested','approved')`,
    values,
  )
  if (pending)
    throw new ConflictException('تا تعیین تکلیف درخواست برداشت نمی‌توانید این حساب را ویرایش یا حذف کنید.')
  const [account] = await q<BankAccount>(
    `UPDATE bank_accounts SET removed_at=statement_timestamp()
     WHERE salon_id=$1 AND id=$2 AND removed_at IS NULL RETURNING ${accountFields}`,
    values,
  )
  if (!account) throw missing()
  return account
}

async function insertAccount(q: Query, salonId: string, data: Fields, previous?: BankAccount) {
  const input = {
    bank: field(data.bank, 'نام بانک', 60, 2),
    holder: field(data.holder, 'نام صاحب حساب', 100, 2),
    iban: field(data.iban, 'شماره شبا', 64),
    cardNumber: data.cardNumber === undefined ? undefined : field(data.cardNumber, 'شماره کارت', 40),
  }
  const bank = findBank(input.bank)
  if (!bank) throw new BadRequestException('بانک را از فهرست انتخاب کنید.')
  const iban = normalizeIban(input.iban)
  const allowStoredCard =
    input.cardNumber === undefined &&
    !!previous?.cardLast4 &&
    previous.iban === iban &&
    findBank(previous.bank)?.name === bank.name
  const errors = bankAccountErrors(input, { allowStoredCard })
  const error = Object.values(errors).find(Boolean)
  if (error) throw new BadRequestException(error)

  // Withdrawals use the IBAN. Keep just the card suffix for identification.
  const suffix = input.cardNumber ? normalizeCardNumber(input.cardNumber).slice(-4) : previous?.cardLast4
  await unique(
    q('INSERT INTO bank_accounts(salon_id,bank,holder,iban,card_last4) VALUES($1,$2,$3,$4,$5)', [
      salonId,
      bank.name,
      input.holder,
      iban,
      suffix,
    ]),
    'این شماره شبا قبلاً ثبت شده است.',
  )
}

async function attachment(q: Query, withdrawalId: string, salonId: string | null) {
  const [file] = await q<WalletAttachment>(
    `SELECT file_name AS name,attachment AS data FROM wallet_withdrawals
    WHERE id=$1 AND ($2::uuid IS NULL OR salon_id=$2) AND attachment IS NOT NULL`,
    [id(withdrawalId), salonId],
  )
  if (!file) throw missing()
  return file
}

@Controller('salons/:id/wallet')
export class SalonWalletController {
  constructor(
    @Inject(Database) private db: Database,
    @Inject(Access) private access: Access,
  ) {}

  private async wallet(req: Request, salonId: string, change?: (q: Query, ownerId: string) => Promise<void>) {
    const { user } = await this.access.own(req, salonId)
    return this.db.transaction(
      async (q) => {
        const salon = await lockedSalon(q, salonId, user.id)
        if (change) {
          if (salon.suspended) throw new ForbiddenException('دسترسی این سالن موقتاً محدود است.')
          await change(q, user.id)
        }
        return snapshot(q, salonId, paymentOrigin(req, true))
      },
      { ownerId: user.id, salonId },
    )
  }

  @Get()
  read(@Req() req: Request, @Param('id') salonId: string) {
    return this.wallet(req, salonId)
  }

  @Get('balance')
  async balance(@Req() req: Request, @Param('id') salonId: string) {
    const { user } = await this.access.own(req, salonId)
    return walletBalance(this.db.scoped({ ownerId: user.id, salonId }), salonId)
  }

  @Post('accounts')
  add(@Req() req: Request, @Param('id') salonId: string, @Body() data: Fields) {
    return this.wallet(req, salonId, (q) => insertAccount(q, salonId, data))
  }

  @Patch('accounts/:accountId')
  edit(
    @Req() req: Request,
    @Param('id') salonId: string,
    @Param('accountId') accountId: string,
    @Body() data: Fields,
  ) {
    return this.wallet(req, salonId, async (q) => {
      const previous = await retireAccount(q, salonId, accountId)
      await insertAccount(q, salonId, data, previous)
    })
  }

  @Delete('accounts/:accountId')
  remove(@Req() req: Request, @Param('id') salonId: string, @Param('accountId') accountId: string) {
    return this.wallet(req, salonId, async (q) => {
      await retireAccount(q, salonId, accountId)
    })
  }

  @Post('withdrawals')
  withdraw(@Req() req: Request, @Param('id') salonId: string, @Body() data: Fields) {
    return this.wallet(req, salonId, async (q, ownerId) => {
      const accountId = id(field(data.accountId, 'حساب بانکی', 36, 36)).toLowerCase()
      const value = amount(data.amount)
      const requestId = requestKey(data)
      const [existing] = await q<{ account_id: string; amount: number }>(
        'SELECT account_id,amount::float8 AS amount FROM wallet_withdrawals WHERE salon_id=$1 AND request_id=$2',
        [salonId, requestId],
      )
      if (existing) {
        if (existing.amount !== value || existing.account_id !== accountId) throw repeated()
        return
      }
      const [account] = await q<{ bank: string }>(
        'SELECT bank FROM bank_accounts WHERE id=$1 AND salon_id=$2 AND removed_at IS NULL',
        [accountId, salonId],
      )
      if (!account) throw missing()
      const [result] = await q<{ id: string }>(
        `INSERT INTO wallet_withdrawals(salon_id,account_id,requested_by,amount,request_id)
        VALUES ($1,$2,$3,$4,$5) RETURNING id`,
        [salonId, accountId, ownerId, value, requestId],
      )
      await moveFunds(q, salonId, 'hold', value, result.id, 'درخواست برداشت به حساب ' + account.bank)
    })
  }

  @Get('withdrawals/:withdrawalId/file')
  async file(@Req() req: Request, @Param('id') salonId: string, @Param('withdrawalId') withdrawalId: string) {
    const { user } = await this.access.own(req, salonId)
    return attachment(this.db.scoped({ ownerId: user.id, salonId }), withdrawalId, salonId)
  }

  @Post('links')
  async invoice(@Req() req: Request, @Param('id') salonId: string, @Body() data: Fields) {
    let createdLinkId = ''
    const wallet = await this.wallet(req, salonId, async (q, ownerId) => {
      if (production) throw new ServiceUnavailableException('درگاه پرداخت هنوز فعال نیست.')
      const value = amount(data.amount, minimumGatewayToman)
      const description = field(data.description, 'شرح پرداخت', 120, 2)
      const requestId = requestKey(data)
      const [existing] = await q<PaymentLink>(
        'SELECT id,amount::float8 AS amount,description FROM payment_links WHERE salon_id=$1 AND request_id=$2',
        [salonId, requestId],
      )
      if (existing) {
        if (existing.amount !== value || existing.description !== description) throw repeated()
        createdLinkId = existing.id
        return
      }
      const [link] = await q<{ id: string }>(
        `INSERT INTO payment_links(salon_id,owner_id,amount,description,request_id)
        VALUES($1,$2,$3,$4,$5) RETURNING id`,
        [salonId, ownerId, value, description, requestId],
      )
      createdLinkId = link.id
    })
    return { ...wallet, createdLinkId }
  }
}

@Controller('admin/wallet')
export class AdminWalletController {
  constructor(
    @Inject(Database) private db: Database,
    @Inject(Access) private access: Access,
  ) {}

  @Get()
  async overview(@Req() req: Request): Promise<AdminWallet> {
    await this.access.admin(req)
    return this.db.transaction(
      async (q) => {
        return {
          balances: await q(`SELECT s.id AS "salonId",${balanceColumns} FROM salons s
          LEFT JOIN wallet_entries e ON s.id=e.salon_id GROUP BY s.id`),
          withdrawals: await q(withdrawals + ' ORDER BY w.created_at DESC'),
          entries: await q(entries + ' ORDER BY created_at DESC'),
          reviews:
            await q(`SELECT c.salon_id AS "salonId",l.amount::float8 AS amount,c.ref_id AS "refId",c.created_at AS "createdAt"
          FROM customer_checkouts c JOIN payment_links l ON c.link_id=l.id WHERE c.state='review'`),
        }
      },
      { admin: true },
      'repeatable read',
    )
  }

  @Get('withdrawals/:withdrawalId/file')
  async file(@Req() req: Request, @Param('withdrawalId') withdrawalId: string) {
    await this.access.admin(req)
    return attachment(this.db.scoped({ admin: true }), withdrawalId, null)
  }

  @Patch('withdrawals/:withdrawalId')
  async review(@Req() req: Request, @Param('withdrawalId') withdrawalId: string, @Body() data: Fields) {
    const admin = await this.access.admin(req)
    const { status, from } = data
    if (!(
      (from === 'requested' && status === 'approved') ||
      (from === 'approved' && status === 'paid') ||
      ((from === 'requested' || from === 'approved') && status === 'rejected')
    ))
      throw new BadRequestException('تغییر وضعیت درخواست برداشت مجاز نیست.')
    if ((status !== 'rejected' && data.reason) || (status === 'approved' && data.attachment))
      throw new BadRequestException('اطلاعات این مرحله را بررسی کنید.')
    const reason = status === 'rejected' ? field(data.reason, 'دلیل رد درخواست', 500, 2) : null
    if (status === 'paid' && !data.attachment) throw new BadRequestException('فیش واریز را پیوست کنید.')
    const file = data.attachment == null ? null : await walletFile(data.attachment)
    return this.db.transaction(
      async (q) => {
        const [row] = await q<{ salon_id: string }>('SELECT salon_id FROM wallet_withdrawals WHERE id=$1', [
          id(withdrawalId),
        ])
        if (!row) throw missing()
        const salonId = row.salon_id
        const salon = await lockedSalon(q, salonId, admin.id, true)
        const [request] = await q<Withdrawal>(withdrawals + ' WHERE w.id=$1 FOR UPDATE OF w', [withdrawalId])
        if (request.status !== from)
          throw new ConflictException('وضعیت درخواست تغییر کرده است. فهرست را به‌روز کنید.')
        if (status === 'approved') {
          if (salon.suspended)
            throw new ForbiddenException('تا رفع تعلیق سالن امکان تأیید برداشت وجود ندارد.')
          await q(
            `UPDATE wallet_withdrawals SET status='approved',approved_by=$2,approved_at=statement_timestamp(),
          updated_at=statement_timestamp() WHERE id=$1`,
            [withdrawalId, admin.id],
          )
        } else {
          await q(
            `UPDATE wallet_withdrawals SET status=$2,reason=$3,file_name=$4,attachment=$5,
          resolved_by=$6,updated_at=statement_timestamp() WHERE id=$1`,
            [withdrawalId, status, reason, file?.name ?? null, file?.data ?? null, admin.id],
          )
          const paid = status === 'paid'
          await moveFunds(
            q,
            salonId,
            paid ? 'withdrawal' : 'release',
            request.amount,
            withdrawalId,
            paid ? 'واریز به حساب ' + request.account.bank : 'آزادسازی مبلغ برداشت ردشده',
          )
        }
        return { ok: true }
      },
      { admin: true },
    )
  }
}
