import { useState } from 'react';
import { Link } from 'react-router-dom';
import Icon from '../components/Icon';
import { useApp } from '../store';

const TABS = [
  ['all', 'All'],
  ['video', 'Videos'],
  ['picture', 'Pictures'],
  ['script', 'Scripts'],
];
const LABEL = { video: 'Video', picture: 'Picture', script: 'Scripts', text: 'Post' };
const thumb = (p) => (p.type === 'video' ? p.media?.poster : p.type === 'picture' ? p.media?.images?.[0]?.src : null);

/** /shortlist: the saved posts as a full page (the side panel is hidden on phones). */
export default function ShortlistPage() {
  const { shortlist, toggleShortlist } = useApp();
  const [tab, setTab] = useState('all');
  const list = shortlist.filter((p) => tab === 'all' || p.type === tab);
  return (
    <>
      <div className="slp-head">
        <h1>Shortlist</h1>
        <p>Watch and use later.</p>
      </div>
      <div className="slp-tabs">
        {TABS.map(([k, l]) => (
          <button key={k} className={tab === k ? 'on' : ''} onClick={() => setTab(k)}>
            {l}
          </button>
        ))}
      </div>
      {list.length === 0 && <p className="muted pad center">Nothing saved yet.</p>}
      {list.map((p) => (
        <div key={p.id} className="card slp-item">
          <div className="slp-th">
            {thumb(p) ? <img src={thumb(p)} alt="" /> : <Icon name={p.type === 'script' ? 'doc' : 'video'} size={34} />}
          </div>
          <div className="slp-info">
            <b>{p.title}</b>
            <span className="muted">{LABEL[p.type]}</span>
            <div className="slp-btns">
              <Link className="btn btn-blue" to={`/post/${p.id}`}>
                Open
              </Link>
              <button className="btn slp-remove" onClick={() => toggleShortlist(p)}>
                Remove
              </button>
            </div>
          </div>
        </div>
      ))}
    </>
  );
}
