-- Forneria Original — verificação em duas etapas (TOTP) no admin.
-- Rode no SQL Editor (projeto correto) depois do 0007.
-- Antes, no painel: Authentication → Sign In / Providers (ou Multi-Factor) →
-- confirme que o MFA por app autenticador (TOTP) está habilitado.
--
-- Sem isto, quem tivesse só a senha ainda poderia gravar dados chamando a API
-- direto, ignorando a tela de código. Agora, para quem ATIVOU o 2FA, o RLS só
-- libera a escrita se a sessão estiver no nível aal2 (código já validado).
-- Quem não ativou continua como antes: qualquer usuário autenticado.

create or replace function public.is_admin()
returns boolean
language sql
stable
security definer
set search_path = public, auth
as $$
  select auth.uid() is not null
    and (
      coalesce(auth.jwt() ->> 'aal', 'aal1') = 'aal2'
      or not exists (
        select 1 from auth.mfa_factors f
        where f.user_id = auth.uid() and f.status = 'verified'
      )
    );
$$;
