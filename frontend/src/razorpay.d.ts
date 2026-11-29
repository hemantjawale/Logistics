export type RazorpayResponse = { razorpay_order_id: string; razorpay_payment_id: string; razorpay_signature: string }
export type RazorpayOrder = { orderId: string; amount: number; currency: string }
export type RazorpayOptions = { key: string; amount: number; currency: string; name: string; description: string; order_id: string; handler: (response: RazorpayResponse) => void | Promise<void>; prefill?: { name?: string; email?: string; contact?: string }; theme?: { color: string }; modal?: { ondismiss: () => void | Promise<void> } }
declare global { interface Window { Razorpay: new (options: RazorpayOptions) => { open(): void; on(event: string, handler: (response: unknown) => void): void } } }
