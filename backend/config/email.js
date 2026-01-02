const nodemailer = require('nodemailer');

// Crea un transporter per inviare email
// Per sviluppo, usa Ethereal (servizio di test email)
// Per produzione, configura SMTP reale (Gmail, SendGrid, AWS SES, etc.)
const createTransporter = async () => {
  // Per sviluppo/test: usa Ethereal Email (test account)
  if (process.env.NODE_ENV !== 'production') {
    // Crea un account di test su Ethereal
    const testAccount = await nodemailer.createTestAccount();
    
    return nodemailer.createTransport({
      host: 'smtp.ethereal.email',
      port: 587,
      secure: false,
      auth: {
        user: testAccount.user,
        pass: testAccount.pass,
      },
    });
  }
  
  // Per produzione: configura il tuo servizio SMTP
  // Esempio con Gmail:
  // return nodemailer.createTransport({
  //   service: 'gmail',
  //   auth: {
  //     user: process.env.EMAIL_USER,
  //     pass: process.env.EMAIL_PASSWORD, // usa App Password, non la password normale
  //   },
  // });
  
  // Esempio con SMTP generico:
  return nodemailer.createTransport({
    host: process.env.SMTP_HOST || 'smtp.example.com',
    port: process.env.SMTP_PORT || 587,
    secure: process.env.SMTP_SECURE === 'true', // true per porta 465, false per altre
    auth: {
      user: process.env.SMTP_USER,
      pass: process.env.SMTP_PASSWORD,
    },
  });
};

// Funzione per inviare email di reset password
const sendPasswordResetEmail = async (to, resetToken) => {
  try {
    const transporter = await createTransporter();
    
    // URL per il reset (adatta in base al tuo frontend URL)
    const resetUrl = `${process.env.FRONTEND_URL || 'http://localhost:5173'}/#/reset-password/${resetToken}`;
    
    const mailOptions = {
      from: `"ESG Suite" <${process.env.EMAIL_FROM || 'noreply@esgsuite.com'}>`,
      to,
      subject: 'Reset Password - ESG Suite',
      html: `
        <!DOCTYPE html>
        <html>
        <head>
          <meta charset="utf-8">
          <style>
            body { font-family: Arial, sans-serif; line-height: 1.6; color: #333; }
            .container { max-width: 600px; margin: 0 auto; padding: 20px; }
            .header { background-color: #2563eb; color: white; padding: 20px; text-align: center; }
            .content { background-color: #f9f9f9; padding: 30px; }
            .button { display: inline-block; padding: 12px 24px; background-color: #2563eb; color: white; text-decoration: none; border-radius: 5px; margin: 20px 0; }
            .footer { text-align: center; padding: 20px; color: #666; font-size: 12px; }
            .warning { color: #dc2626; font-weight: bold; }
          </style>
        </head>
        <body>
          <div class="container">
            <div class="header">
              <h1>ESG Suite</h1>
            </div>
            <div class="content">
              <h2>Richiesta Reset Password</h2>
              <p>Hai richiesto di reimpostare la tua password. Clicca sul pulsante qui sotto per procedere:</p>
              <p style="text-align: center;">
                <a href="${resetUrl}" class="button">Reimposta Password</a>
              </p>
              <p>Oppure copia e incolla questo link nel tuo browser:</p>
              <p style="word-break: break-all; color: #2563eb;">${resetUrl}</p>
              <p class="warning">⚠️ Questo link è valido per 1 ora.</p>
              <p>Se non hai richiesto questa reimpostazione, ignora questa email. La tua password rimarrà invariata.</p>
            </div>
            <div class="footer">
              <p>© ${new Date().getFullYear()} ESG Suite. Tutti i diritti riservati.</p>
              <p>Questa è una email automatica, non rispondere a questo messaggio.</p>
            </div>
          </div>
        </body>
        </html>
      `,
      text: `
        ESG Suite - Reset Password
        
        Hai richiesto di reimpostare la tua password.
        
        Clicca sul seguente link per procedere:
        ${resetUrl}
        
        ⚠️ Questo link è valido per 1 ora.
        
        Se non hai richiesto questa reimpostazione, ignora questa email.
        
        © ${new Date().getFullYear()} ESG Suite
      `,
    };
    
    const info = await transporter.sendMail(mailOptions);
    
    // In sviluppo, mostra l'URL di preview Ethereal
    if (process.env.NODE_ENV !== 'production') {
      console.log('Preview URL:', nodemailer.getTestMessageUrl(info));
    }
    
    return { success: true, messageId: info.messageId };
  } catch (error) {
    console.error('Error sending email:', error);
    return { success: false, error: error.message };
  }
};

module.exports = {
  sendPasswordResetEmail,
};
