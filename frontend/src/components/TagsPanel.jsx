import { useEffect, useState } from 'react';
import { buscarTagsDoTemplate } from '../api';

// Lista as tags {} que já existem dentro do template Word.
export default function TagsPanel() {
  const [tags, setTags] = useState(null);
  const [erro, setErro] = useState('');

  useEffect(() => {
    buscarTagsDoTemplate()
      .then((r) => setTags(r.tags))
      .catch((e) => setErro(e.message));
  }, []);

  return (
    <div className="max-w-3xl space-y-4">
      <p className="text-sm text-slate-600">
        Estas são as tags <code className="rounded bg-slate-100 px-1">{'{ }'}</code> encontradas hoje em{' '}
        <code className="rounded bg-slate-100 px-1">backend/templates/modelo.docx</code>. Para criar uma
        nova: escreva a tag no Word, salve o arquivo e depois adicione a mesma palavra (sem chaves) em{' '}
        <code className="rounded bg-slate-100 px-1">backend/src/mapping.js</code>.
      </p>

      {erro && <p className="rounded-lg bg-rose-50 p-3 text-sm text-rose-700">{erro}</p>}
      {!tags && !erro && <p className="text-sm text-slate-400">Lendo template…</p>}

      {tags && (
        <div className="flex flex-wrap gap-2">
          {tags.length === 0 && <p className="text-sm text-slate-400">Nenhuma tag ainda.</p>}
          {tags.map((t) => (
            <span
              key={t}
              className="rounded-lg border border-slate-200 bg-white px-3 py-1.5 font-mono text-xs text-indigo-600 shadow-sm"
            >{`{${t}}`}</span>
          ))}
        </div>
      )}
    </div>
  );
}
