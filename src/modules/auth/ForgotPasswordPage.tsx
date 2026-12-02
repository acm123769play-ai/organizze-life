import { useState, type FormEvent } from 'react';
import { Link } from 'react-router-dom';
import { Button, Input, useToast } from '@/components/ui';
import { useAuth } from '@/context/AuthContext';
import { validateEmail } from '@/lib/crypto';
import { AuthLayout } from './AuthLayout';

export default function ForgotPasswordPage() {
  const { sendPasswordReset } = useAuth();
  const toast = useToast();

  const [email, setEmail] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [sent, setSent] = useState(false);
  const [loading, setLoading] = useState(false);

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    setError(null);
    const e1 = validateEmail(email);
    if (e1) return setError(e1);

    setLoading(true);
    try {
      await sendPasswordReset(email);
      setSent(true);
      toast.success('Link de recuperação enviado para seu e-mail.');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Não foi possível enviar o e-mail de recuperação.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <AuthLayout
      title="Recuperar senha"
      subtitle="Enviaremos um link seguro para você redefinir sua senha"
      footer={
        <>
          Lembrou a senha?{' '}
          <Link to="/login" className="font-medium text-brand-700 hover:underline">
            Voltar ao login
          </Link>
        </>
      }
    >
      {sent ? (
        <div className="space-y-4">
          <p className="rounded-xl border border-positive/30 bg-positive-soft p-3 text-sm text-slate-800">
            Enviamos um link de recuperação para <strong>{email}</strong>. Abra o e-mail e clique no link para definir uma nova senha.
          </p>
          <Link to="/login" className="block">
            <Button block size="lg">
              Voltar ao login
            </Button>
          </Link>
        </div>
      ) : (
        <form onSubmit={submit} className="space-y-4" noValidate>
          <Input label="E-mail da conta" type="email" autoComplete="email" value={email} onChange={(e) => setEmail(e.target.value)} autoFocus />
          {error && <p className="rounded-lg bg-negative-soft px-3 py-2 text-sm text-negative">{error}</p>}
          <Button type="submit" block size="lg" loading={loading}>
            Enviar link de recuperação
          </Button>
        </form>
      )}
    </AuthLayout>
  );
}
