// Endereço e chave pública do projeto Supabase. Usados pelo app e pela página de login das IAs
// (pagina-login/), que não pode importar supabase.ts porque ele puxa o Capacitor.

// Chave "anon" do Supabase: é pública por definição (vai dentro de todo app).
// Quem protege os dados são as regras RLS no banco — cada usuário só vê o que é dele.
export const URL = import.meta.env.VITE_SUPABASE_URL || 'https://jvcxkriotebdqadjeysg.supabase.co'
export const ANON = import.meta.env.VITE_SUPABASE_ANON_KEY || 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6Imp2Y3hrcmlvdGViZHFhZGpleXNnIiwicm9sZSI6ImFub24iLCJpYXQiOjE3NzExODA1MDgsImV4cCI6MjA4Njc1NjUwOH0._jyX_A-N4Cnj-FLtRzBFF4zooav3dedUhS5zl5ZitYA'

// Push remoto (Firebase). Precisa de android/app/google-services.json:
// sem esse arquivo, registrar o push derruba o app no Android.
export const PUSH_FIREBASE = true

// Site público do app (GitHub Pages, pasta pagina-login/): política de privacidade, termos,
// excluir conta, criar senha nova e a página de login das IAs. Termina com barra.
export const SITE = 'https://lucascf19.github.io/Lifegamifing/'
// Domínio do app web. É ligado ao app Android (public/.well-known/assetlinks.json), então senhas salvas aqui
// são sugeridas no app. Por isso o link de "esqueci minha senha" aponta para cá.
export const SITE_APP = 'https://app-gamificacao.vercel.app/'
