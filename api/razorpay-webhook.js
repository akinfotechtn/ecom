const crypto = require('crypto');

const FIRESTORE_ORDERS_URL =
  'https://firestore.googleapis.com/v1/projects/ecom-33627/databases/(default)/documents/orders';

function toFirestoreField(val) {
  if (val === null || val === undefined) return { nullValue: null };
  if (typeof val === 'boolean') return { booleanValue: val };
  if (typeof val === 'number') {
    return Number.isInteger(val) ? { integerValue: String(val) } : { doubleValue: val };
  }
  return { stringValue: String(val) };
}

function toFirestoreFields(obj) {
  const fields = {};
  for (const [k, v] of Object.entries(obj)) {
    if (v !== undefined) fields[k] = toFirestoreField(v);
  }
  return fields;
}

module.exports = async function handler(req, res) {
  if (req.method === 'OPTIONS') {
    return res.status(200).end();
  }
  if (req.method !== 'POST') {
    return res.status(405).json({ success: false, message: 'Method Not Allowed' });
  }

  try {
    const webhookSecret = process.env.RAZORPAY_WEBHOOK_SECRET || '';
    const signature = req.headers['x-razorpay-signature'] || '';
    const rawBody = typeof req.body === 'string' ? req.body : JSON.stringify(req.body || {});

    if (!webhookSecret) {
      console.warn('RAZORPAY_WEBHOOK_SECRET is not configured on Vercel.');
      return res.status(500).json({ success: false, message: 'Webhook secret not configured.' });
    }

    const expectedSig = crypto
      .createHmac('sha256', webhookSecret)
      .update(rawBody)
      .digest('hex');

    if (!signature || signature !== expectedSig) {
      return res.status(400).json({ success: false, message: 'Invalid webhook signature.' });
    }

    const event = typeof req.body === 'string' ? JSON.parse(req.body) : (req.body || {});
    const eventType = event.event || '';

    if (eventType !== 'payment.captured' && eventType !== 'order.paid') {
      return res.status(200).json({ success: true, ignored: true, event: eventType });
    }

    const payment = event.payload?.payment?.entity;
    if (!payment || !payment.id) {
      return res.status(200).json({ success: true, ignored: true, reason: 'No payment entity' });
    }

    const rzpPaymentId = payment.id;
    const rzpOrderId = payment.order_id || '';
    const notesOrderId = payment.notes?.orderId || '';
    const amountInr = Math.round((Number(payment.amount || 0)) / 100);

    // Search existing orders in Firestore to avoid duplicates
    let matchedDocName = null;
    try {
      const listRes = await fetch(`${FIRESTORE_ORDERS_URL}?pageSize=1000`);
      if (listRes.ok) {
        const listJson = await listRes.json();
        const docs = listJson.documents || [];
        for (const doc of docs) {
          const f = doc.fields || {};
          const docId = doc.name.split('/').pop();
          const docPayId = f.razorpayPaymentId?.stringValue || f.paymentId?.stringValue || '';
          const docRzpOrdId = f.razorpayOrderId?.stringValue || '';
          if (
            (notesOrderId && docId === notesOrderId) ||
            (docPayId && docPayId === rzpPaymentId) ||
            (rzpOrderId && docRzpOrdId && docRzpOrdId === rzpOrderId)
          ) {
            matchedDocName = doc.name;
            break;
          }
        }
      }
    } catch (lookupErr) {
      console.warn('Webhook Firestore lookup error:', lookupErr.message);
    }

    if (matchedDocName) {
      // Update existing order with verified Razorpay Payment ID
      const patchFields = {
        razorpayPaymentId: rzpPaymentId,
        paymentId: rzpPaymentId,
        webhookVerified: true,
        webhookVerifiedAt: new Date().toISOString()
      };
      const maskParams = Object.keys(patchFields)
        .map(k => `updateMask.fieldPaths=${encodeURIComponent(k)}`)
        .join('&');
      await fetch(`https://firestore.googleapis.com/v1/${matchedDocName}?${maskParams}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ fields: toFirestoreFields(patchFields) })
      });
      return res.status(200).json({ success: true, action: 'updated', paymentId: rzpPaymentId });
    }

    // Fallback: create order if customer closed browser before checkout.html saved it
    const fallbackOrderId = notesOrderId || `AK-WH-${rzpPaymentId.slice(-8).toUpperCase()}`;
    const fallbackOrder = {
      id: fallbackOrderId,
      customerName: payment.notes?.customerName || 'Razorpay Customer',
      phone: payment.contact || '',
      email: payment.email || '',
      paymentMethod: 'ONLINE',
      paymentStatus: 'PAID_ONLINE',
      paymentId: rzpPaymentId,
      razorpayPaymentId: rzpPaymentId,
      razorpayOrderId: rzpOrderId,
      finalTotal: amountInr,
      totalAmount: amountInr,
      advancePaid: amountInr,
      balanceOnDelivery: 0,
      status: 'PROCESSING',
      webhookCreated: true,
      webhookVerified: true,
      createdAt: new Date().toISOString()
    };

    await fetch(`${FIRESTORE_ORDERS_URL}?documentId=${encodeURIComponent(fallbackOrderId)}`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ fields: toFirestoreFields(fallbackOrder) })
    });

    return res.status(200).json({ success: true, action: 'created_fallback', orderId: fallbackOrderId, paymentId: rzpPaymentId });
  } catch (err) {
    console.error('Razorpay webhook error:', err);
    return res.status(500).json({ success: false, message: err.message || String(err) });
  }
};

