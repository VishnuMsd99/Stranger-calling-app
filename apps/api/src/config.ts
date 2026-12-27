import dotenv from 'dotenv';
import path from 'node:path';

dotenv.config({ path: path.resolve(process.cwd(), '../../.env') });
dotenv.config();

export const config = {
  nodeEnv: process.env.NODE_ENV || 'development',
  port: Number(process.env.PORT || 4000),
  appName: process.env.APP_NAME || 'CareNlove',
  jwtSecret: process.env.JWT_SECRET || 'dev-only-secret-change-in-production-32chars',
  adminEmail: process.env.ADMIN_EMAIL || 'admin@webtooliner.com',
  adminPassword: process.env.ADMIN_PASSWORD || 'ChangeMeStrongAdminPass!123',
  corsOrigin: process.env.CORS_ORIGIN || '*',
  allowDemoLogin: process.env.ALLOW_DEMO_LOGIN === 'true' || process.env.NODE_ENV !== 'production',
  databaseUrl: process.env.DATABASE_URL || '',
  sqlitePath: process.env.SQLITE_PATH || path.resolve(process.cwd(), 'data/dev.sqlite'),
  redisUrl: process.env.REDIS_URL || '',
  livekitUrl: process.env.LIVEKIT_URL || '',
  livekitApiKey: process.env.LIVEKIT_API_KEY || '',
  livekitApiSecret: process.env.LIVEKIT_API_SECRET || '',
  turnUrl: process.env.TURN_URL || '',
  turnUsername: process.env.TURN_USERNAME || '',
  turnCredential: process.env.TURN_CREDENTIAL || '',
  otpProvider: (process.env.OTP_PROVIDER || 'dev') as 'dev' | 'fast2sms' | 'msg91' | 'smsalert',
  fast2smsApiKey: process.env.FAST2SMS_API_KEY || '',
  msg91AuthKey: process.env.MSG91_AUTH_KEY || '',
  msg91TemplateId: process.env.MSG91_TEMPLATE_ID || '',
  smsalertApiKey: process.env.SMSALERT_API_KEY || '',
  smsalertSenderId: process.env.SMSALERT_SENDER_ID || '',
  smsalertOtpTemplate:
    process.env.SMSALERT_OTP_TEMPLATE || 'Your OTP for CareNlove login is {otp}. Do not share it with anyone.',
  smsalertTemplateId: process.env.SMSALERT_TEMPLATE_ID || '',
  razorpayKeyId: process.env.RAZORPAY_KEY_ID || '',
  razorpayKeySecret: process.env.RAZORPAY_KEY_SECRET || '',
  razorpayWebhookSecret: process.env.RAZORPAY_WEBHOOK_SECRET || '',
  razorpayXAccountNumber: process.env.RAZORPAYX_ACCOUNT_NUMBER || '',
  truecallerPartnerKey: process.env.TRUECALLER_PARTNER_KEY || '',
  googleClientId: process.env.GOOGLE_CLIENT_ID || '',
  firebaseServiceAccountJson: process.env.FIREBASE_SERVICE_ACCOUNT_JSON || '',
  firebaseServiceAccountPath: process.env.FIREBASE_SERVICE_ACCOUNT_PATH || '',
  googlePlayPackageName: process.env.GOOGLE_PLAY_PACKAGE_NAME || 'com.webtooliner.webtooliner_mobile',
  googlePlayServiceAccountJson: process.env.GOOGLE_PLAY_SERVICE_ACCOUNT_JSON || '',
  googlePlayServiceAccountPath: process.env.GOOGLE_PLAY_SERVICE_ACCOUNT_PATH || '',
};
