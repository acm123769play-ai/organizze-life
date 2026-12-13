import { Breadcrumb, Card, PageHeader } from '@/components/ui';

export default function LegalPage({ doc }: { doc: 'privacy' | 'terms' }) {
  const isPrivacy = doc === 'privacy';

  return (
    <div className="mx-auto max-w-3xl space-y-5">
      <Breadcrumb items={[{ label: 'Início', to: '/' }, { label: 'Configurações', to: '/settings' }, { label: isPrivacy ? 'Política de Privacidade' : 'Termos de Uso' }]} />
      <PageHeader
        title={isPrivacy ? 'Política de Privacidade (LGPD)' : 'Termos de Uso'}
        subtitle="Organizze Life: Plataforma de Gestão Pessoal"
        back="/settings"
      />

      <Card className="space-y-4 text-sm leading-relaxed text-slate-600 dark:text-slate-300">
        {isPrivacy ? (
          <>
            <section className="space-y-1.5">
              <h2 className="text-base font-semibold text-slate-900 dark:text-slate-50">1. Coleta e Finalidade dos Dados</h2>
              <p>
                O Organizze Life armazena apenas os dados fornecidos diretamente por você (nome, e-mail de autenticação e registros pessoais de finanças, dívidas, rotina, estudos, metas, hábitos, notas e prompts) com a finalidade exclusiva de disponibilizar as funcionalidades da plataforma.
              </p>
            </section>
            <section className="space-y-1.5">
              <h2 className="text-base font-semibold text-slate-900 dark:text-slate-50">2. Isolamento, Segurança e Armazenamento</h2>
              <p>
                Cada conta possui isolamento estrito no banco de dados PostgreSQL via Row Level Security (RLS) vinculada ao identificador autenticado do usuário. Senhas nunca são armazenadas em texto puro e toda comunicação ocorre por HTTPS.
              </p>
            </section>
            <section className="space-y-1.5">
              <h2 className="text-base font-semibold text-slate-900 dark:text-slate-50">3. Seus Direitos segundo a LGPD (Lei 13.709/2018)</h2>
              <p>
                Você pode acessar, corrigir, exportar todos os seus dados em formato JSON/CSV e excluir definitivamente sua conta e todos os registros associados a qualquer momento diretamente em Configurações &gt; Backup e Configurações &gt; Perfil.
              </p>
            </section>
            <section className="space-y-1.5">
              <h2 className="text-base font-semibold text-slate-900 dark:text-slate-50">4. Uso de Inteligência Artificial</h2>
              <p>
                O acesso do Assistente de IA aos módulos da plataforma é opcional e controlado por permissões individuais nas configurações. Nenhuma transação ou alteração definitiva é executada sem confirmação explícita.
              </p>
            </section>
          </>
        ) : (
          <>
            <section className="space-y-1.5">
              <h2 className="text-base font-semibold text-slate-900 dark:text-slate-50">1. Aceitação e Uso da Plataforma</h2>
              <p>
                Ao criar uma conta no Organizze Life, você concorda em utilizar a plataforma para organização pessoal de finanças, tarefas, estudos, metas e produtividade, mantendo a confidencialidade das suas credenciais de acesso.
              </p>
            </section>
            <section className="space-y-1.5">
              <h2 className="text-base font-semibold text-slate-900 dark:text-slate-50">2. Caráter Informativo</h2>
              <p>
                Os relatórios financeiros, simulações de quitação de dívidas e sugestões do Assistente de IA têm caráter de apoio à organização pessoal e não substituem aconselhamento financeiro, contábil ou jurídico profissional.
              </p>
            </section>
            <section className="space-y-1.5">
              <h2 className="text-base font-semibold text-slate-900 dark:text-slate-50">3. Disponibilidade e Backup</h2>
              <p>
                Recomendamos a exportação periódica dos seus backups na aba Configurações &gt; Backup. Você mantém titularidade integral sobre todos os dados inseridos na sua conta.
              </p>
            </section>
          </>
        )}
      </Card>
    </div>
  );
}
