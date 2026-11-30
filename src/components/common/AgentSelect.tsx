import { useEffect, useState } from 'react';
import { Select, type SelectProps } from '@mantine/core';
import { useDebouncedValue } from '@mantine/hooks';
import { agentsApi } from '../../api';

interface AgentSelectProps extends Omit<SelectProps, 'data' | 'value' | 'onChange' | 'searchValue' | 'onSearchChange'> {
  value: string | null;
  // Name of the selected agent, shown before the search results load
  valueLabel?: string;
  onChange: (agentId: string | null) => void;
}

const LIMIT = 30;

// Searchable agent picker - the backend filters by name; the selected agent is loaded on its own
export function AgentSelect({ value, valueLabel, onChange, ...props }: AgentSelectProps) {
  const [search, setSearch] = useState('');
  const [options, setOptions] = useState<{ value: string; label: string }[]>([]);
  const [loading, setLoading] = useState(false);
  const [selected, setSelected] = useState<{ value: string; label: string } | null>(null);

  // Selected agent's name - from the caller, or loaded by id
  useEffect(() => {
    if (!value) {
      setSelected(null);
      return;
    }
    if (valueLabel) {
      setSelected({ value, label: valueLabel });
      return;
    }
    let cancelled = false;
    agentsApi
      .getById(value)
      .then((agent) => {
        if (!cancelled) setSelected({ value: agent.id, label: agent.name });
      })
      .catch(() => {});
    return () => {
      cancelled = true;
    };
  }, [value, valueLabel]);

  // The input shows the selected name after a pick - that is not a search
  const query = search === selected?.label ? '' : search;
  const [debouncedSearch] = useDebouncedValue(query, 300);

  useEffect(() => {
    let cancelled = false;
    setLoading(true);
    agentsApi
      .list({ name: debouncedSearch || undefined, sortBy: 'name', sortOrder: 'asc', limit: LIMIT })
      .then(({ agents }) => {
        if (!cancelled) setOptions(agents.map((agent) => ({ value: agent.id, label: agent.name })));
      })
      .catch(() => {})
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [debouncedSearch]);

  // Keep the selected agent in the data even when the search doesn't return it
  const data = selected && selected.value === value && !options.some((o) => o.value === selected.value)
    ? [selected, ...options]
    : options;

  return (
    <Select
      placeholder="Select agent"
      searchable
      // Options already come filtered from the backend
      filter={({ options: all }) => all}
      nothingFoundMessage={loading ? 'Loading...' : 'No agents found'}
      {...props}
      data={data}
      value={value}
      onChange={onChange}
      searchValue={search}
      onSearchChange={setSearch}
    />
  );
}
