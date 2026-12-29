import 'reflect-metadata'
import './env.js'
import {
  BadRequestException,
  type CanActivate,
  type ExecutionContext,
  ForbiddenException,
  HttpException,
  Module,
} from '@nestjs/common'
import type { NestExpressApplication } from '@nestjs/platform-express'
import { NestFactory } from '@nestjs/core'
import cookieParser from 'cookie-parser'
import type { Request, Response } from 'express'
import { Access, sessionHash } from './access.js'
import { AuthController } from './auth.js'
import { Database } from './database.js'
import { AdminController, PublicController } from './platform.js'
import { SalonsController } from './salons.js'
import { SalonSettingsController } from './settings.js'
import { SmsService } from './sms.js'
import { StaffController } from './staff.js'
import { Subscriptions } from './subscriptions.js'
import { SalonWalletController, AdminWalletController } from './wallet.js'
import { SmsPaymentsController } from './checkout.js'
import { PersonalWalletController, SalonDepositsController, WalletDepositService } from './wallet-deposits.js'
import { phone } from './validation.js'

@Module({
  controllers: [
    AuthController,
    SalonsController,
    SalonSettingsController,
    StaffController,
    SalonWalletController,
    AdminWalletController,
    PersonalWalletController,
    SalonDepositsController,
    SmsPaymentsController,
    PublicController,
    AdminController,
  ],
  providers: [Access, Database, Subscriptions, SmsService, WalletDepositService],
})
class MirayApi {}

// The local proxy already checks Origin. Also reject cross-origin browser requests
// made directly to the loopback API, and throttle unauthenticated form submissions.
class RequestGuard implements CanActivate {
  private attempts = new Map<string, number>()
  private resetAt = Date.now() + 60_000

  canActivate(context: ExecutionContext) {
    const http = context.switchToHttp()
    const req = http.getRequest<Request>()
    http.getResponse<Response>().set('Cache-Control', 'private, no-store')
    if (req.method === 'GET') return true

    const origin = req.get('origin')
    if (origin && (!URL.canParse(origin) || new URL(origin).host !== req.get('host'))) {
      throw new ForbiddenException('مبدأ نامعتبر است.')
    }
    if (req.body == null) req.body = {}
    if (typeof req.body !== 'object' || Array.isArray(req.body))
      throw new BadRequestException('درخواست نامعتبر است.')
    if (
      /^\/api\/(?:auth\/(?:start|login|request|verify|reset)|me\/password|contact|demos)\/?$/i.test(req.path)
    ) {
      const now = Date.now()
      if (now >= this.resetAt) {
        this.attempts.clear()
        this.resetAt = now + 60_000
      }
      const route = req.path.toLowerCase().replace(/\/$/, '')
      const key = route === '/api/me/password' ? sessionHash(req) : phone(req.body.phone)
      const bucketRoute = route === '/api/auth/start' ? '/api/auth/request' : route
      // Bound both per-account retries and total work on this API process.
      for (const [bucket, limit] of [
        [bucketRoute, 180],
        [bucketRoute + ':' + key, 8],
      ] as const) {
        const count = (this.attempts.get(bucket) ?? 0) + 1
        if (count > limit || this.attempts.size >= 10_000)
          throw new HttpException('تعداد درخواست‌ها زیاد است. یک دقیقه دیگر تلاش کنید.', 429)
        this.attempts.set(bucket, count)
      }
    }
    return true
  }
}

async function start() {
  const app = await NestFactory.create<NestExpressApplication>(MirayApi)
  // Keep large JSON bodies limited to private withdrawal documents.
  const upload = /^\/api\/admin\/wallet\/withdrawals\/[0-9a-f-]{36}$/i
  app.useBodyParser('json', {
    limit: '3mb',
    type: (req) =>
      req.method === 'PATCH' &&
      upload.test(req.url || '') &&
      req.headers['content-type']?.startsWith('application/json'),
  })
  app.useBodyParser('json', { limit: '100kb' })
  app.setGlobalPrefix('api')
  app.use(cookieParser())
  app.useGlobalGuards(new RequestGuard())
  app.enableShutdownHooks()
  await app.listen(Number(process.env.API_PORT || 4000), '127.0.0.1')
}

void start()
