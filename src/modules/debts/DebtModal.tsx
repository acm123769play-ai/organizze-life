import { useState, type FormEvent } from 'react';
import { Button, Input, Modal, MoneyInput, Textarea, useAction } from '@/components/ui';
import { create, update } from '@/data/api';
import { isValidISODate, today } from '@/lib/dates';
import type { Debt } from '@/types';

export function DebtModal({ initial, onClose }: { initial?: Debt | null; onClose: () => void }) {
  const isNew = !initial?.id;
  const run = useAction();

  const [creditor, setCreditor] = useState(initial?.creditor ?? '');
  const [description, setDescription] = useState(initial?.description ?? '');
  const [originalAmount, setOriginalAmount] = useState<number | null>(initial?.originalAmount ?? null);
  const [startingBalance, setStartingBalance] = useState<number | null>(initial?.startingBalance ?? null);
  const [balanceTouched, setBalanceTouched] = useState(!isNew);
  const [interestRate, setInterestRate] = useState(initial?.interestRate != null ? String(initial.interestRate) : '');
  const [totalInstallments, setTotalInstallments] = useState(String(initial?.totalInstallments ?? 1));
  const [installmentAmount, setInstallmentAmount] = useState<number | null>(initial?.installmentAmount ?? null);
  const [installmentTouched, setInstallmentTouched] = useState(!isNew);
  const [firstDueDate, setFirstDueDate] = useState(initial?.firstDueDate ?? today());
  const [notes, setNotes] = useState(initial?.notes ?? '');
  const [error, setError] = useState<string | null>(null);

  const updateDerivedInstallment = (bal: number | null, nStr: string) => {
    if (installmentTouched) return;
    const n = Number(nStr);
    if (bal && bal > 0 && Number.isInteger(n) && n >= 1) {
      setInstallmentAmount(Math.ceil(bal / n));
    }
  };

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    setError(null);
    if (!creditor.trim()) return setError('Digite o nome do credor.');
    if (!originalAmount || originalAmount <= 0) return setError('O valor original deve ser maior que zero.');
    if (!startingBalance || startingBalance <= 0) return setError('O saldo devedor atual deve ser maior que zero.');
    const n = Number(totalInstallments);
    if (!Number.isInteger(n) || n < 1 || n > 600) return setError('O total de parcelas deve ser entre 1 e 600.');
    if (!installmentAmount || installmentAmount <= 0) return setError('O valor da parcela deve ser maior que zero.');
    if (!isValidISODate(firstDueDate)) return setError('Digite uma data de vencimento válida.');
    const rate = interestRate.trim() === '' ? null : Number(interestRate.replace(',', '.'));
    if (rate !== null && (Number.isNaN(rate) || rate < 0)) return setError('A taxa de juros deve ser 0 ou maior.');

    const payload = {
      creditor: creditor.trim(),
      description: description.trim() || undefined,
      originalAmount,
      startingBalance,
      interestRate: rate,
      totalInstallments: n,
      installmentAmount,
      firstDueDate,
      notes: notes.trim() || undefined,
    };

    const ok = await run(
      async () => {
        if (isNew) await create('debts', payload);
        else await update('debts', initial!.id, payload);
        return true;
      },
      isNew ? 'Dívida adicionada' : 'Dívida atualizada',
    );
    if (ok) onClose();
  };

  return (
    <Modal open onClose={onClose} title={isNew ? 'Nova dívida' : 'Editar dívida'}>
      <form onSubmit={submit} className="space-y-4">
        <Input label="Credor" value={creditor} onChange={(e) => setCreditor(e.target.value)} autoFocus />
        <Input label="Descrição (opcional)" value={description} onChange={(e) => setDescription(e.target.value)} />

        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
          <MoneyInput
            label="Valor original"
            value={originalAmount}
            onChange={(v) => {
              setOriginalAmount(v);
              if (!balanceTouched) {
                setStartingBalance(v);
                updateDerivedInstallment(v, totalInstallments);
              }
            }}
          />
          <MoneyInput
            label="Saldo devedor atual"
            value={startingBalance}
            onChange={(v) => {
              setBalanceTouched(true);
              setStartingBalance(v);
              updateDerivedInstallment(v, totalInstallments);
            }}
          />
        </div>

        <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
          <Input
            label="Parcelas"
            type="number"
            min={1}
            max={600}
            value={totalInstallments}
            onChange={(e) => {
              setTotalInstallments(e.target.value);
              updateDerivedInstallment(startingBalance, e.target.value);
            }}
          />
          <MoneyInput
            label="Valor da parcela"
            value={installmentAmount}
            onChange={(v) => {
              setInstallmentTouched(true);
              setInstallmentAmount(v);
            }}
          />
          <Input
            label="Juros (% / mês)"
            inputMode="decimal"
            placeholder="0"
            value={interestRate}
            onChange={(e) => setInterestRate(e.target.value)}
          />
        </div>

        <Input label="Primeiro / próximo vencimento" type="date" value={firstDueDate} onChange={(e) => setFirstDueDate(e.target.value)} />
        <Textarea label="Observações" value={notes} onChange={(e) => setNotes(e.target.value)} rows={2} />

        {error && <p className="text-xs text-negative">{error}</p>}

        <div className="flex justify-end gap-2 pt-2">
          <Button variant="secondary" onClick={onClose}>
            Cancelar
          </Button>
          <Button type="submit">{isNew ? 'Salvar dívida' : 'Atualizar'}</Button>
        </div>
      </form>
    </Modal>
  );
}
