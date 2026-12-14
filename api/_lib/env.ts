export interface ServerEnv {
  supabaseUrl: string;
  supabaseServiceRoleKey: string;
  jwtSecretCustomer: string;
  jwtSecretOwner: string;
  qrKey: string;
}

/**
 * Membaca environment variable wajib; melempar error jelas jika belum disetel.
 */
export function requireEnv(name: string): string {
  const value = process.env[name]?.trim();
  if (!value) {
    throw new Error(`Environment variable ${name} belum disetel.`);
  }
  return value;
}

/**
 * Mengambil seluruh environment variable wajib untuk serverless API.
 */
export function getServerEnv(): ServerEnv {
  return {
    supabaseUrl: requireEnv('SUPABASE_URL'),
    supabaseServiceRoleKey: requireEnv('SUPABASE_SERVICE_ROLE_KEY'),
    jwtSecretCustomer: requireEnv('JWT_SECRET_CUSTOMER'),
    jwtSecretOwner: requireEnv('JWT_SECRET_OWNER'),
    qrKey: requireEnv('QR_KEY'),
  };
}
