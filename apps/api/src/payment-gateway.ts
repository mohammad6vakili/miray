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
