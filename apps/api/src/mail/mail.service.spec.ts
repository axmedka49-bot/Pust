import { MailService } from './mail.service';

const sendMail = jest.fn();
jest.mock('nodemailer', () => ({ createTransport: jest.fn(() => ({ sendMail })) }));

const config = (values: Record<string, string>) => ({ get: (k: string) => values[k] }) as never;
const msg = { to: 'a@b.c', subject: 'Hi', html: '<p>x</p>' };

describe('MailService', () => {
  beforeEach(() => sendMail.mockReset());

  it('only logs when SMTP_HOST is not set', async () => {
    await new MailService(config({})).send(msg);
    expect(sendMail).not.toHaveBeenCalled();
  });

  it('sends through SMTP when configured', async () => {
    sendMail.mockResolvedValue({});
    await new MailService(config({ SMTP_HOST: 'smtp.test', MAIL_FROM: 'ERP <e@x.y>' })).send(msg);
    expect(sendMail).toHaveBeenCalledWith({ from: 'ERP <e@x.y>', to: 'a@b.c', subject: 'Hi', html: '<p>x</p>' });
  });

  it('does not throw when sending fails', async () => {
    sendMail.mockRejectedValue(new Error('down'));
    await expect(new MailService(config({ SMTP_HOST: 'smtp.test' })).send(msg)).resolves.toBeUndefined();
  });
});
