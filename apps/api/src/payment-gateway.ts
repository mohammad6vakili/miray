import { ServiceUnavailableException } from '@nestjs/common'
import { minimumGatewayToman } from '../../../packages/contracts/index.js'
import { production } from './env.js'

/** Use the server-calculated total. Only the outgoing gateway request uses rials. */
export async function sendGatewayPayment<T>(
  amountToman: number,
  send: (amountRial: number) => Promise<T>,
): Promise<T> {
  if (!Number.isSafeInteger(amountToman) || amountToman <= 0 || amountToman > Number.MAX_SAFE_INTEGER / 10) {
    throw new RangeError('مبلغ پرداخت معتبر نیست.')
  }
  return send(amountToman * 10)
}

// Share simultaneous requests within this process. The database lock and
// persisted authority remain the source of truth across processes and retries.
export async function once<T>(requests: Map<string, Promise<T>>, key: string, run: () => Promise<T>) {
  const pending = requests.get(key)
  if (pending) return pending
  const work = run()
  requests.set(key, work)
  try {
    return await work
  } finally {
    requests.delete(key)
  }
}

const gateway = 'https://sandbox.zarinpal.com/pg/'
const unavailable = () =>
  new ServiceUnavailableException('ارتباط با درگاه پرداخت برقرار نشد. دوباره تلاش کنید.')
type Reply = {
  data?: { code?: number; authority?: string; ref_id?: number | string }
  errors?: { code?: number }
}

const declined = (reply: Reply) => reply.errors?.code === -51 || reply.data?.code === -51

async function post(
  method: 'request' | 'verify',
  amountToman: number,
  fields: Record<string, string>,
): Promise<Reply> {
  // The sandbox accepts any UUID. Never use production credentials or a user-supplied gateway URL.
  if (production) throw unavailable()
  const merchant_id = process.env.ZARINPAL_SANDBOX_MERCHANT_ID || '31cbafd2-f8a2-45f1-b1f9-43c02bd4464f'
  return sendGatewayPayment(amountToman, async (amount) => {
    try {
      const response = await fetch(gateway + 'v4/payment/' + method + '.json', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
        body: JSON.stringify({ merchant_id, amount, ...fields }),
        redirect: 'error',
        signal: AbortSignal.timeout(10000),
      })
      const reply = (await response.json()) as Reply
      if (!reply || typeof reply !== 'object') throw unavailable()
      // A validation response may carry a definitive non-payment. Never
      // accept a success code from a failed HTTP request.
      if (!response.ok && !(method === 'verify' && [400, 422].includes(response.status) && declined(reply))) {
        throw unavailable()
      }
      return reply
    } catch {
      throw unavailable()
    }
  })
}

export async function requestPayment(due: number, callbackUrl: string, description: string) {
  if (due < minimumGatewayToman)
    throw new ServiceUnavailableException(
      `حداقل مبلغ پرداخت آنلاین ${minimumGatewayToman.toLocaleString('fa-IR')} تومان است.`,
    )
  const { data, errors } = await post('request', due, {
    currency: 'IRR',
    callback_url: callbackUrl,
    description,
  })
  if (
    errors?.code ||
    data?.code !== 100 ||
    typeof data.authority !== 'string' ||
    !/^S[a-zA-Z0-9]{35}$/.test(data.authority)
  )
    throw unavailable()
  return data.authority
}

export const paymentUrl = (authority: string) => gateway + 'StartPay/' + authority

const verifying = new Map<string, Promise<string | null>>()

export function verifyPayment(due: number, authority: string) {
  return once(verifying, JSON.stringify([authority, due]), () => verifyWithGateway(due, authority))
}

async function verifyWithGateway(due: number, authority: string): Promise<string | null> {
  const reply = await post('verify', due, { authority })
  if (declined(reply)) return null
  const { data, errors } = reply
  if (errors?.code || (data?.code !== 100 && data?.code !== 101)) throw unavailable()
  const ref = data.ref_id
  if ((typeof ref !== 'string' && !Number.isSafeInteger(ref)) || !/^[1-9]\d{0,19}$/.test(String(ref)))
    throw unavailable()
  return String(ref)
}
