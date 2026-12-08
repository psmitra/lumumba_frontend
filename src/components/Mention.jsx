import { useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { Avatar } from './Icon';
import { ME } from '../data/mock';

const esc = (x) => x.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

/** Ids of the people written as "@Full Name" in a text: the API notifies them. */
export const mentionIds = (text, users) =>
  users.filter((u) => text.includes(`@${u.name}`)).map((u) => u.id).slice(0, 20);

/** Turns "@Full Name" in a text into links to that person's profile. */
export function renderMentions(text, users) {
  if (!text) return text;
  const byName = new Map([...users, ME].map((u) => [u.name, u]));
  const names = [...byName.keys()].map(esc).sort((a, b) => b.length - a.length);
  if (!names.length || !text.includes('@')) return text;
  return text.split(new RegExp(`(@(?:${names.join('|')}))`, 'g')).map((part, i) => {
    if (i % 2 === 0) return part;
    const u = byName.get(part.slice(1));
    return (
      <Link key={i} to={`/creator/${u.id}`} className="mention" onClick={(e) => e.stopPropagation()}>
        {part}
      </Link>
    );
  });
}

/**
 * <input> or <textarea> with @mention suggestions (type "@" and a name).
 * Arrow keys + Enter/Tab pick, Esc closes. onChange receives the string value.
 */
export default function MentionField({
  multiline,
  value,
  onChange,
  users,
  inputRef,
  onKeyDown,
  placement = 'above',
  ...rest
}) {
  const own = useRef(null);
  const ref = inputRef || own;
  const [mq, setMq] = useState(null); // { start, q }
  const [idx, setIdx] = useState(0);

  const q = mq?.q.toLowerCase();
  const matches = mq
    ? users
        .filter((u) => u.name.toLowerCase().startsWith(q) || u.name.toLowerCase().split(' ').some((w) => w.startsWith(q)))
        .slice(0, 6)
    : [];

  const detect = (text, caret) => {
    const m = /(^|\s)@([A-Za-z]*(?: [A-Za-z]*)?)$/.exec(text.slice(0, caret));
    if (m) {
      setMq({ start: caret - m[2].length - 1, q: m[2] });
      setIdx(0);
    } else setMq(null);
  };

  const pick = (u) => {
    const caret = ref.current.selectionStart;
    const next = `${value.slice(0, mq.start)}@${u.name} ${value.slice(caret)}`;
    const pos = mq.start + u.name.length + 2;
    onChange(next);
    setMq(null);
    requestAnimationFrame(() => {
      ref.current?.focus();
      ref.current?.setSelectionRange(pos, pos);
    });
  };

  const keys = (e) => {
    if (matches.length) {
      if (e.key === 'ArrowDown') return (e.preventDefault(), setIdx((i) => (i + 1) % matches.length));
      if (e.key === 'ArrowUp') return (e.preventDefault(), setIdx((i) => (i - 1 + matches.length) % matches.length));
      if (e.key === 'Enter' || e.key === 'Tab') return (e.preventDefault(), pick(matches[idx]));
      if (e.key === 'Escape') return (e.stopPropagation(), setMq(null));
    }
    onKeyDown?.(e);
  };

  const Tag = multiline ? 'textarea' : 'input';
  return (
    <div className="mf">
      <Tag
        {...rest}
        ref={ref}
        value={value}
        onChange={(e) => (onChange(e.target.value), detect(e.target.value, e.target.selectionStart))}
        onKeyDown={keys}
        onBlur={(e) => (setMq(null), rest.onBlur?.(e))}
      />
      {matches.length > 0 && (
        <div className={`mention-menu ${placement}`}>
          {matches.map((u, i) => (
            <button
              type="button"
              key={u.id}
              className={i === idx ? 'on' : ''}
              onMouseDown={(e) => (e.preventDefault(), pick(u))}
              onMouseEnter={() => setIdx(i)}
            >
              <Avatar who={u} size={24} /> {u.name}
            </button>
          ))}
        </div>
      )}
    </div>
  );
}
