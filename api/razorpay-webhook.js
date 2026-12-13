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

async function getRawBody(req) {
  if (Buffer.isBuffer(req.body)) return req.body.toString('utf8');
  if (typeof req.body === 'string') return req.body;
  if (req.rawBody) return Buffer.isBuffer(req.rawBody) ? req.rawBody.toString('utf8') : String(req.rawBody);

  if (req.readable && !req.readableEnded) {
    const chunks = [];
    for await (const chunk of req) {
      chunks.push(typeof chunk === 'string' ? Buffer.from(chunk) : chunk);
    }
    if (chunks.length > 0) return Buffer.concat(chunks).toString('utf8');
  }

  return JSON.stringify(req.body || {});
}

async function handler(req, res) {
  if (req.method === 'OPTIONS') {
    return res.status(200).end();
  }
  if (req.method !== 'POST') {
    return res.status(405).json({ success: false, message: 'Method Not Allowed' });
  }

  try {
    const webhookSecret = (process.env.RAZORPAY_WEBHOOK_SECRET || '').trim();
    const signature = String(req.headers['x-razorpay-signature'] || '').trim();
    const rawBody = await getRawBody(req);

    if (!webhookSecret) {
      console.warn('RAZORPAY_WEBHOOK_SECRET is not configured on Vercel.');
      return res.status(500).json({ success: false, message: 'Webhook secret not configured.' });
    }

    const expectedSig = crypto
      .createHmac('sha256', webhookSecret)
      .update(rawBody, 'utf8')
      .digest('hex');

    if (!signature || signature !== expectedSig) {
      console.warn('Razorpay webhook signature mismatch.', {
        hasSignature: !!signature,
        bodyLength: rawBody.length
      });
      return res.status(400).json({ success: false, message: 'Invalid webhook signature.' });
    }

    const event = rawBody ? JSON.parse(rawBody) : (req.body || {});
    const eventType = event.event || '';
    console.log('Razorpay webhook received:', eventType);

    const allowedEvents = ['payment.captured', 'order.paid', 'payment.authorized'];
    if (!allowedEvents.includes(eventType)) {
      return res.status(200).json({ success: true, ignored: true, event: eventType });
    }

    const payment = event.payload?.payment?.entity;
    if (!payment || !payment.id) {
      console.warn('Razorpay webhook missing payment entity:', eventType);
      return res.status(200).json({ success: true, ignored: true, reason: 'No payment entity' });
    }

    const rzpPaymentId = payment.id;
    const rzpOrderId = payment.order_id || '';
    const notesOrderId = payment.notes?.orderId || '';
    const amountInr = Math.round((Number(payment.amount || 0)) / 100);

    // Search existing orders in Firestore to avoid duplicates
    const findMatchingOrderDoc = async () => {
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
              return doc.name;
            }
          }
        }
      } catch (lookupErr) {
        console.warn('Webhook Firestore lookup error:', lookupErr.message);
      }
      return null;
    };

    let matchedDocName = await findMatchingOrderDoc();
    // Wait briefly and re-check so checkout.html finishes saving before creating a fallback order
    if (!matchedDocName) {
      await new Promise(resolve => setTimeout(resolve, 3500));
      matchedDocName = await findMatchingOrderDoc();
    }

    if (matchedDocName) {
      const patchFields = {
        razorpayPaymentId: rzpPaymentId,
        paymentId: rzpPaymentId,
        webhookVerified: true,
        webhookVerifiedAt: new Date().toISOString()
      };
      const maskParams = Object.keys(patchFields)
        .map(k => `updateMask.fieldPaths=${encodeURIComponent(k)}`)
        .join('&');
      const patchRes = await fetch(`https://firestore.googleapis.com/v1/${matchedDocName}?${maskParams}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ fields: toFirestoreFields(patchFields) })
      });
      if (!patchRes.ok) {
        console.error('Webhook Firestore PATCH failed:', patchRes.status, await patchRes.text());
      } else {
        console.log('Razorpay webhook verified & updated order:', matchedDocName.split('/').pop(), rzpPaymentId);
      }
      return res.status(200).json({ success: true, action: 'updated', paymentId: rzpPaymentId });
    }

    // Fallback: create order if customer closed browser before checkout.html saved it
    const fallbackOrderId = notesOrderId || `AK-WH-${rzpPaymentId.slice(-8).toUpperCase()}`;
    const resolvedCustomerName =
      payment.notes?.customerName ||
      payment.notes?.name ||
      payment.card?.name ||
      (payment.email ? payment.email.split('@')[0] : '') ||
      'Customer';
    const fallbackOrder = {
      id: fallbackOrderId,
      customerName: resolvedCustomerName,
      phone: payment.notes?.phone || payment.contact || '',
      email: payment.notes?.email || payment.email || '',
      address: payment.notes?.address || '',
      city: payment.notes?.city || '',
      state: payment.notes?.state || '',
      pincode: payment.notes?.pincode || '',
      companyName: payment.notes?.companyName || '',
      customerGstin: payment.notes?.customerGstin || '',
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
      webhookVerifiedAt: new Date().toISOString(),
      createdAt: new Date().toISOString()
    };

    const createRes = await fetch(`${FIRESTORE_ORDERS_URL}?documentId=${encodeURIComponent(fallbackOrderId)}`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ fields: toFirestoreFields(fallbackOrder) })
    });
    if (!createRes.ok) {
      console.error('Webhook Firestore POST failed:', createRes.status, await createRes.text());
    } else {
      console.log('Razorpay webhook created fallback order:', fallbackOrderId, rzpPaymentId);
    }

    return res.status(200).json({ success: true, action: 'created_fallback', orderId: fallbackOrderId, paymentId: rzpPaymentId });
  } catch (err) {
    console.error('Razorpay webhook error:', err);
    return res.status(500).json({ success: false, message: err.message || String(err) });
  }
}

handler.config = {
  api: {
    bodyParser: false
  }
};

module.exports = handler;
