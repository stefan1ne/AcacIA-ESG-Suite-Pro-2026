const Stripe = require('stripe');
const User = require('../models/user.model');

const stripe = new Stripe(process.env.STRIPE_SECRET_KEY);

// @desc    Create a Stripe Checkout session
// @route   POST /api/payments/create-checkout-session
// @access  Private (Consultant)
exports.createCheckoutSession = async (req, res) => {
    const { type, companyData, companyId } = req.body; // type is 'activation' or 'renewal'
    const consultant = req.user;

    if (!consultant.annualFee || consultant.annualFee <= 0) {
        return res.status(400).json({ message: 'Consultant annual fee is not set or invalid.' });
    }

    // Calculate price including 22% VAT and convert to cents
    const priceInEuros = consultant.annualFee * 1.22;
    const priceInCents = Math.round(priceInEuros * 100);

    try {
        let session;
        if (type === 'activation') {
            if (!companyData || !companyData.email || !companyData.companyType) {
                return res.status(400).json({ message: 'Company data including type is required for activation.' });
            }
            session = await stripe.checkout.sessions.create({
                payment_method_types: ['card'],
                line_items: [{
                    price_data: {
                        currency: 'eur',
                        product_data: {
                            name: `ESG Suite Annual License - ${companyData.companyName}`,
                        },
                        unit_amount: priceInCents,
                    },
                    quantity: 1,
                }],
                mode: 'payment',
                success_url: `${process.env.FRONTEND_URL}/#/users?payment_status=success`,
                cancel_url: `${process.env.FRONTEND_URL}/#/users?payment_status=cancelled`,
                metadata: {
                    type: 'activation',
                    consultantId: consultant._id.toString(),
                    ...companyData
                },
            });
        } else if (type === 'renewal') {
            const company = await User.findById(companyId);
            if (!company) return res.status(404).json({ message: 'Company to renew not found.'});

             session = await stripe.checkout.sessions.create({
                payment_method_types: ['card'],
                line_items: [{
                    price_data: {
                        currency: 'eur',
                        product_data: {
                            name: `ESG Suite Annual License Renewal - ${company.companyName}`,
                        },
                        unit_amount: priceInCents,
                    },
                    quantity: 1,
                }],
                mode: 'payment',
                success_url: `${process.env.FRONTEND_URL}/#/users?payment_status=success`,
                cancel_url: `${process.env.FRONTEND_URL}/#/users?payment_status=cancelled`,
                metadata: {
                    type: 'renewal',
                    companyId: companyId,
                },
            });
        } else {
             return res.status(400).json({ message: 'Invalid session type.' });
        }

        res.json({ id: session.id });

    } catch (error) {
        console.error("Stripe session error:", error);
        res.status(500).json({ message: 'Failed to create payment session.' });
    }
};

// @desc    Handle Stripe webhook events
// @route   POST /api/payments/webhook
// @access  Public (called by Stripe)
exports.handleWebhook = async (req, res) => {
    const sig = req.headers['stripe-signature'];
    const webhookSecret = process.env.STRIPE_WEBHOOK_SECRET;

    let event;
    try {
        event = stripe.webhooks.constructEvent(req.body, sig, webhookSecret);
    } catch (err) {
        console.log(`Webhook signature verification failed.`, err.message);
        return res.status(400).send(`Webhook Error: ${err.message}`);
    }

    // Handle the event
    if (event.type === 'checkout.session.completed') {
        const session = event.data.object;
        const metadata = session.metadata;

        try {
            if (metadata.type === 'activation') {
                const { consultantId, ...companyData } = metadata;

                const companyExists = await User.findOne({ email: companyData.email });
                if (companyExists) {
                    console.log(`Webhook Info: Company with email ${companyData.email} already exists. Payment was successful but not creating duplicate user.`);
                    return res.status(200).json({ received: true, message: 'User already exists' });
                }

                await User.create({
                    ...companyData,
                    password: Math.random().toString(36).slice(-8), // Temp password
                    role: 'company',
                    consultantId: consultantId,
                    activationDate: new Date(),
                    renewalDate: new Date(new Date().setFullYear(new Date().getFullYear() + 1)),
                });
                console.log('Webhook Success: New company activated from Stripe payment.', companyData.companyName);

            } else if (metadata.type === 'renewal') {
                 await User.findByIdAndUpdate(metadata.companyId, {
                    renewalDate: new Date(new Date().setFullYear(new Date().getFullYear() + 1)),
                });
                console.log('Webhook Success: Company subscription renewed.', metadata.companyId);
            }
        } catch (error) {
            console.error("Webhook fulfillment error:", error);
            // Don't send 500 to Stripe, they will retry. Log it for manual check.
            return res.status(200).json({ received: true, error: 'Internal processing failed' });
        }
    }

    res.status(200).json({ received: true });
};