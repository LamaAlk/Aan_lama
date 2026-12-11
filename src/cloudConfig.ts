/**
 * Settings of the shared database (Supabase).
 *
 * These two values are NOT secrets: the publishable/anon key is designed to be shipped
 * inside the website. Data is protected by the row-level security rules in
 * /supabase/setup.sql. Never put the service_role / secret key here.
 *
 * While they are empty, the app runs in local-only mode.
 */
export const SUPABASE_URL = 'https://itisiwyimvozktusidyp.supabase.co';
export const SUPABASE_ANON_KEY = 'sb_publishable_ZBBqDx9nK5frMWxEL4GOBA_hxyz-Os7';

/**
 * The admin account (created by hand in Supabase → Authentication → Users, auto-confirmed).
 * It is not a real mailbox and no e-mail is ever sent to it. In the app the admin signs in
 * with the name "admin" and her password. Only this account issues flags and publishes
 * the shared library.
 */
export const ADMIN_EMAIL = 'admin@raqim.codes';
export const ADMIN_LOGIN_NAME = 'admin';
