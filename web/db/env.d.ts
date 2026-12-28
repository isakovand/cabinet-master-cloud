declare namespace Cloudflare {
  interface Env {
    DB: D1Database;
    SITE_ORIGIN?: string;
    ADMIN_LOGIN?: string;
    ADMIN_PASSWORD_PHC?: string;
  }
}
