import Link from "next/link";

export function SetupRequired() {
  return <main className="setup"><section className="setup-card"><p className="eyebrow">One setup step</p><h1>Connect your Supabase project</h1><p>This app is ready, but it needs project credentials before accounts and shared data can work.</p><ol><li>Copy <code>.env.example</code> to <code>.env.local</code>.</li><li>Add your Supabase URL and publishable key.</li><li>Run the migration in <code>supabase/migrations</code>.</li><li>Restart <code>npm run dev</code>.</li></ol><p className="tiny muted">The application shows this safe state instead of failing when configuration is absent.</p><Link href="/" className="btn btn-soft">Back home</Link></section></main>;
}
