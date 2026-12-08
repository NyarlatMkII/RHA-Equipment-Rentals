// ============================================================
// Equipment Rental System Configuration
// Replace the placeholder values below with your Supabase
// project details (Project Settings -> API).
//
// Leave as-is to preview the app in local Demo Mode.
// ============================================================

window.APP_CONFIG = {
  ORG_NAME: "RHA Equipment Rentals",
  SUPABASE_URL: "https://krpqlagdkwcbnabqhyum.supabase.co/rest/v1/",          // e.g. "https://abcdefghijklmno.supabase.co"
  SUPABASE_ANON_KEY: "eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6ImtycHFsYWdka3djYm5hYnFoeXVtIiwicm9sZSI6ImFub24iLCJpYXQiOjE3OTY3NjU2NzQsImV4cCI6MjExMjM0MTY3NH0.VNtx7hbRuKL9KB5OSYDC16zrVbIhySG2DwxRyFgu2ME", // Safe to expose publicly when RLS is enabled
  // Internal email used behind the scenes for the single shared Staff Password login
  STAFF_AUTH_EMAIL: "staff@rentals.local"
};
