import { useState, useRef, useEffect, useMemo } from 'react';
import { X, ChevronDown } from 'lucide-react';
import { Input } from './Input';
import { cn } from '../../lib/utils';

export default function Combobox({
  id,
  name,
  value,
  onChange,
  onSelectOption,
  options = [],
  placeholder = '',
  className = '',
  maxResults = 50,
}) {
  const [isOpen, setIsOpen] = useState(false);
  const [highlightedIndex, setHighlightedIndex] = useState(-1);
  const containerRef = useRef(null);
  const inputRef = useRef(null);

  const filteredOptions = useMemo(() => {
    const query = (value || '').trim().toLowerCase();
    if (!query) return options.slice(0, maxResults);

    const exact = [];
    const childStart = [];
    const startsWith = [];
    const includes = [];

    for (const opt of options) {
      const lower = opt.toLowerCase();
      const parts = lower.split(':');
      const child = parts[parts.length - 1].trim();

      if (lower === query) {
        exact.push(opt);
      } else if (child.startsWith(query)) {
        childStart.push(opt);
      } else if (lower.startsWith(query)) {
        startsWith.push(opt);
      } else if (lower.includes(query)) {
        includes.push(opt);
      }
    }

    return [...exact, ...childStart, ...startsWith, ...includes].slice(0, maxResults);
  }, [options, value, maxResults]);

  useEffect(() => {
    const handleOutsideClick = (e) => {
      if (containerRef.current && !containerRef.current.contains(e.target)) {
        setIsOpen(false);
        setHighlightedIndex(-1);
      }
    };
    document.addEventListener('mousedown', handleOutsideClick);
    document.addEventListener('touchstart', handleOutsideClick);
    return () => {
      document.removeEventListener('mousedown', handleOutsideClick);
      document.removeEventListener('touchstart', handleOutsideClick);
    };
  }, []);

  const selectItem = (option) => {
    onChange(option);
    onSelectOption?.(option);
    setIsOpen(false);
    setHighlightedIndex(-1);
  };

  const handleKeyDown = (e) => {
    if (!isOpen && (e.key === 'ArrowDown' || e.key === 'ArrowUp')) {
      setIsOpen(true);
      setHighlightedIndex(0);
      return;
    }
    if (!isOpen) return;

    if (e.key === 'ArrowDown') {
      e.preventDefault();
      setHighlightedIndex((prev) =>
        filteredOptions.length === 0 ? -1 : (prev + 1) % filteredOptions.length
      );
    } else if (e.key === 'ArrowUp') {
      e.preventDefault();
      setHighlightedIndex((prev) =>
        filteredOptions.length === 0 ? -1 : (prev - 1 + filteredOptions.length) % filteredOptions.length
      );
    } else if (e.key === 'Enter' && highlightedIndex >= 0 && filteredOptions[highlightedIndex]) {
      e.preventDefault();
      selectItem(filteredOptions[highlightedIndex]);
    } else if (e.key === 'Escape') {
      setIsOpen(false);
      setHighlightedIndex(-1);
    }
  };

  const handleClear = () => {
    onChange('');
    setIsOpen(false);
    setHighlightedIndex(-1);
    inputRef.current?.focus();
  };

  const renderOptionLabel = (option) => {
    const parts = option.split(':');
    if (parts.length <= 1) {
      return <span className="truncate">{option}</span>;
    }
    const parent = parts.slice(0, -1).join(':');
    const child = parts[parts.length - 1];
    return (
      <span className="truncate">
        <span className="text-slate-400 dark:text-slate-500">{parent}:</span>
        <span className="font-medium text-slate-900 dark:text-slate-100">{child}</span>
      </span>
    );
  };

  return (
    <div ref={containerRef} className="relative">
      <div className="relative">
        <Input
          ref={inputRef}
          id={id}
          name={name}
          type="text"
          role="combobox"
          aria-expanded={isOpen}
          aria-autocomplete="list"
          value={value}
          onChange={(e) => {
            onChange(e.target.value);
            setIsOpen(true);
            setHighlightedIndex(-1);
          }}
          onFocus={() => setIsOpen(true)}
          onKeyDown={handleKeyDown}
          placeholder={placeholder}
          autoComplete="off"
          className={cn('dark:text-slate-100 pr-16', className)}
        />
        <div className="absolute right-2 top-1/2 -translate-y-1/2 flex items-center gap-0.5">
          {value && (
            <button
              type="button"
              onClick={handleClear}
              className="text-slate-400 hover:text-slate-600 dark:text-slate-500 dark:hover:text-slate-300 p-1 rounded"
              aria-label={`Clear ${name || 'field'}`}
            >
              <X className="h-4 w-4" />
            </button>
          )}
          <button
            type="button"
            onClick={() => setIsOpen((prev) => !prev)}
            className="text-slate-400 hover:text-slate-600 dark:text-slate-500 dark:hover:text-slate-300 p-1 rounded"
            aria-label={`Toggle ${name || 'options'}`}
            tabIndex={-1}
          >
            <ChevronDown className={cn('h-4 w-4 transition-transform', isOpen && 'rotate-180')} />
          </button>
        </div>
      </div>

      {isOpen && options.length > 0 && (
        <ul
          role="listbox"
          className="absolute z-40 mt-1 max-h-56 w-full overflow-auto rounded-md border border-slate-200 bg-white py-1 text-sm shadow-lg dark:border-slate-700 dark:bg-slate-900"
        >
          {filteredOptions.length === 0 ? (
            <li className="px-3 py-2 text-xs text-slate-500 dark:text-slate-400">
              No matches — keep typing to use custom value
            </li>
          ) : (
            filteredOptions.map((option, idx) => {
              const isSelected = option === value;
              const isHighlighted = idx === highlightedIndex;
              return (
                <li
                  key={option}
                  role="option"
                  aria-selected={isSelected}
                  onMouseDown={(e) => {
                    e.preventDefault();
                    selectItem(option);
                  }}
                  onMouseEnter={() => setHighlightedIndex(idx)}
                  className={cn(
                    'flex cursor-pointer items-center justify-between px-3 py-2 text-slate-800 dark:text-slate-200',
                    isHighlighted && 'bg-slate-100 dark:bg-slate-800',
                    isSelected && 'bg-emerald-50 text-emerald-700 dark:bg-emerald-950/50 dark:text-emerald-300'
                  )}
                >
                  {renderOptionLabel(option)}
                </li>
              );
            })
          )}
        </ul>
      )}
    </div>
  );
}
