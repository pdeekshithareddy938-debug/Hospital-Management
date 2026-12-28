export interface RazorpayOrderInfo {
  orderId: string;
  amount: number;
  currency: string;
  keyId: string;
  receipt: string;
}

declare global {
  interface Window {
    Razorpay?: any;
  }
}

let scriptPromise: Promise<void> | null = null;

export function loadRazorpayCheckoutScript(): Promise<void> {
  if (typeof window === 'undefined') return Promise.reject(new Error('Browser window unavailable.'));
  if (window.Razorpay) return Promise.resolve();
  if (scriptPromise) return scriptPromise;

  scriptPromise = new Promise((resolve, reject) => {
    const script = document.createElement('script');
    script.src = 'https://checkout.razorpay.com/v1/checkout.js';
    script.async = true;
    script.onload = () => resolve();
    script.onerror = () => reject(new Error('Failed to load Razorpay Checkout SDK.'));
    document.body.appendChild(script);
  });
  return scriptPromise;
}

export async function openRazorpayCheckout({
  order,
  description,
  prefill,
}: {
  order: RazorpayOrderInfo;
  description: string;
  prefill?: { name?: string; email?: string; contact?: string };
}): Promise<{ razorpayOrderId: string; razorpayPaymentId: string; razorpaySignature: string }> {
  await loadRazorpayCheckoutScript();

  return new Promise((resolve, reject) => {
    if (!window.Razorpay) {
      reject(new Error('Razorpay Checkout SDK did not initialize.'));
      return;
    }

    const rzp = new window.Razorpay({
      key: order.keyId,
      amount: order.amount,
      currency: order.currency,
      name: 'MICRO360 Smart Hospital',
      description,
      order_id: order.orderId,
      prefill: prefill || {},
      theme: { color: '#0066FF' },
      modal: {
        ondismiss: () => reject(new Error('Razorpay payment window was closed before completion.')),
      },
      handler: (response: any) => {
        resolve({
          razorpayOrderId: response.razorpay_order_id,
          razorpayPaymentId: response.razorpay_payment_id,
          razorpaySignature: response.razorpay_signature,
        });
      },
    });
    rzp.open();
  });
}
