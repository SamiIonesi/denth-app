import { Search } from 'lucide-react';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { useNavigate } from 'react-router-dom';
import { DataTable, type Column } from '@/components/ui/data-table';
import { Input } from '@/components/ui/field';
import { PageHeader } from '@/components/ui/page-header';
import { Pagination } from '@/components/ui/pagination';
import { QueryState } from '@/components/ui/query-state';
import { usePaged } from '@/lib/queries';
import { useDebounced } from '@/lib/useDebounced';
import type { Patient } from '@/types/domain';

const PAGE_SIZE = 20;

export default function PatientsPage() {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const [search, setSearch] = useState('');
  const [page, setPage] = useState(1);
  const query = useDebounced(search);
  const list = usePaged<Patient>('/patients', { search: query, page, limit: PAGE_SIZE });

  const columns: Column<Patient>[] = [
    { key: 'name', header: t('patients.name'), cell: (p) => <span className="font-medium">{p.lastName} {p.firstName}</span> },
    { key: 'phone', header: t('common.phone'), cell: (p) => p.phoneNo },
    { key: 'email', header: t('common.email'), cell: (p) => p.user.email },
    { key: 'city', header: t('patients.city'), cell: (p) => p.city?.name ?? '-' },
  ];

  return (
    <div className="space-y-6">
      <PageHeader title={t('patients.title')} />
      <div className="relative max-w-md">
        <Search className="pointer-events-none absolute left-3 top-3.5 h-4 w-4 text-ink-soft" aria-hidden />
        <Input
          className="pl-9"
          type="search"
          placeholder={t('patients.search')}
          aria-label={t('patients.search')}
          value={search}
          onChange={(e) => { setSearch(e.target.value); setPage(1); }}
        />
      </div>
      <QueryState query={list}>
        {(result) => (
          <>
            <DataTable columns={columns} rows={result.data} rowKey={(p) => p.id} onRowClick={(p) => navigate(`/patients/${p.id}`)} />
            <Pagination page={page} total={result.total} limit={PAGE_SIZE} onPage={setPage} />
          </>
        )}
      </QueryState>
    </div>
  );
}
