import { post } from '../api/client.js'

// Razorpay Checkout: load their script once, open the payment window, then have our server
// verify the signature. Rejects with { cancelled: true } when the person closes the window.
const SCRIPT = 'https://checkout.razorpay.com/v1/checkout.js'
let loading

const loadCheckout = () => {
  if (window.Razorpay) return Promise.resolve()
  if (!loading) {
    loading = new Promise((resolve, reject) => {
      const el = document.createElement('script')
      el.src = SCRIPT
      el.onload = resolve
      el.onerror = () => { loading = undefined; reject(new Error('Could not load the payment window. Check your connection and try again.')) }
      document.head.appendChild(el)
    })
  }
  return loading
}

// order = the object returned by POST /payments/*-orders { keyId, orderId, amount, currency, description }
const openCheckout = async (order, { name, email } = {}) => {
  await loadCheckout()
  return new Promise((resolve, reject) => {
    // A failed attempt keeps the window open for a retry, so only report it once the window is closed
    let failure
    const rzp = new window.Razorpay({
      key: order.keyId,
      order_id: order.orderId,
      amount: order.amount,
      currency: order.currency,
      name: 'FounderSpace',
      description: order.description,
      prefill: { name, email },
      theme: { color: '#2563eb' },
      handler: resolve,
      modal: { ondismiss: () => reject(failure || { cancelled: true }) },
    })
    rzp.on('payment.failed', (res) => { failure = new Error(res?.error?.description || 'The payment failed. You have not been charged.') })
    rzp.open()
  })
}

// Opens Checkout and verifies the result on our server. Resolves with the server's payment summary.
export const payForOrder = async (order, prefill) => {
  const paid = await openCheckout(order, prefill)
  const res = await post('/payments/verify', paid)
  return res.data
}

export const isCancelled = (err) => err?.cancelled === true
