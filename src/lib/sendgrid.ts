import sgMail from '@sendgrid/mail'

let initialized = false

function init(): void {
  if (!initialized) {
    const apiKey = process.env.SENDGRID_API_KEY
    if (!apiKey) throw new Error('SENDGRID_API_KEY is not configured')
    sgMail.setApiKey(apiKey)
    initialized = true
  }
}

export interface EmailParams {
  to: string
  subject: string
  text: string
  html: string
}

export async function sendEmail(params: EmailParams): Promise<string> {
  init()

  const from = {
    email: process.env.FROM_EMAIL ?? 'no-reply@upic.com',
    name: process.env.FROM_NAME ?? 'UPIC Emergency Dental',
  }

  const [response] = await sgMail.send({ ...params, from })
  return (response.headers['x-message-id'] as string) ?? ''
}
