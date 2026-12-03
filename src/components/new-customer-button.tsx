'use client';

import { useState } from 'react';
import { useRouter } from 'next/navigation';
import { CreateCustomerModal } from '@/components/global-search';
import { Icon } from '@/components/ui/icon';

export function NewCustomerButton({ canCreate, className }: { canCreate: boolean; className?: string }) {
  const [open, setOpen] = useState(false);
  const router = useRouter();

  if (!canCreate) return null;

  return (
    <>
      <button type="button" className={className ?? 'btn-copper'} onClick={() => setOpen(true)}>
        <Icon name="plus" size={15} /> 新建客户
      </button>
      <CreateCustomerModal
        open={open}
        onClose={() => setOpen(false)}
        onCreated={(id) => {
          setOpen(false);
          router.push(`/customers/${id}`);
        }}
      />
    </>
  );
}
