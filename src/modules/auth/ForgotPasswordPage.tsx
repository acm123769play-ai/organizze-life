import { useState, type FormEvent } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { Button, Input, useToast } from '@/components/ui';
import { useAuth } from '@/context/AuthContext';
import { validateEmail, validatePassword } from '@/lib/crypto';
import { AuthLayout } from './AuthLayout';

export default function ForgotPasswordPage() {
  const { resetPasswordWithRecoveryKey } = useAuth();
  const navigate = useNavigate();
  const toast = useToast();

  const [email, setEmail] = useState('');
  const [recoveryKey, setRecoveryKey] = useState('');
  const [password, setPassword] = useState('');
  const [confirm, setConfirm] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    setError(null);
    const e1 = validateEmail(email);
    if (e1) return setError(e1);
    if (!recoveryKey.trim()) return setError('Digite sua chave de recuperação.');
    const e2 = validatePassword(password);
    if (e2) return setError(e2);
    if (password !== confirm) return setError('As senhas não coincidem.');

    setLoading(true);
    try {
      await resetPasswordWithRecoveryKey(email, recoveryKey, password);
      toast.success('Senha redefinida com sucesso. Faça login com a nova senha.');
      navigate('/login', { replace: true });
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Não foi possível redefinir a senha.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <AuthLayout
      title="Recuperar senha"
      subtitle="Use seu e-mail e a chave de recuperação gerada no Perfil"
      footer={
        <>
          Lembrou a senha?{' '}
          <Link to="/login" className="font-medium text-brand-700 hover:underline">
            Voltar ao login
          </Link>
        </>
      }
    >
      <form onSubmit={submit} className="space-y-4" noValidate>
        <Input label="E-mail da conta" type="email" autoComplete="email" value={email} onChange={(e) => setEmail(e.target.value)} autoFocus />
        <Input
          label="Chave de recuperação"
          placeholder="OL-XXXX-XXXX-XXXX-XXXX"
          value={recoveryKey}
          onChange={(e) => setRecoveryKey(e.target.value)}
        />
        <Input
          label="Nova senha"
          type="password"
          autoComplete="new-password"
          value={password}
          onChange={(e) => setPassword(e.target.value)}
          hint="Pelo menos 8 caracteres, com letras e números."
        />
        <Input
          label="Confirmar nova senha"
          type="password"
          autoComplete="new-password"
          value={confirm}
          onChange={(e) => setConfirm(e.target.value)}
        />
        {error && <p className="rounded-lg bg-negative-soft px-3 py-2 text-sm text-negative">{error}</p>}
        <Button type="submit" block size="lg" loading={loading}>
          Redefinir senha
        </Button>
        <p className="text-center text-xs text-slate-400">
          Os dados ficam salvos localmente neste dispositivo. Caso ainda não tenha sua chave, gere-a em Configurações &gt; Perfil enquanto estiver conectado.
        </p>
      </form>
    </AuthLayout>
  );
}
