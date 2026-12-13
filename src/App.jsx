import { Navigate, Route, Routes } from 'react-router-dom';
import Layout from './components/Layout';
import EditProfile from './pages/EditProfile';
import ShortlistPage from './pages/ShortlistPage';
import { NotificationsPage } from './components/Notifications';
import { CreatorPage, Home, Pictures, PostPage, Scripts, Search, Subscriptions, Videos } from './pages/Pages';
import { PLATFORMS } from './data/platforms';

/** /radio and /tv: old links go to the platform's own site. */
function External({ url }) {
  window.location.replace(url);
  return null;
}

export default function App() {
  return (
    <Routes>
      {/* sign-in, sign-up and passwords are on sumduma.com now (see AuthGate); old links go home */}
      {['login', 'signup', 'forgot-password', 'reset-password'].map((p) => (
        <Route key={p} path={p} element={<Navigate to="/" replace />} />
      ))}
      <Route element={<Layout />}>
        <Route index element={<Home />} />
        <Route path="videos" element={<Videos />} />
        <Route path="pictures" element={<Pictures />} />
        <Route path="scripts" element={<Scripts />} />
        <Route path="subscriptions" element={<Subscriptions />} />
        <Route path="search" element={<Search />} />
        <Route path="post/:id" element={<PostPage />} />
        <Route path="posts/:id" element={<PostPage />} />
        <Route path="creator/:id" element={<CreatorPage />} />
        <Route path="shortlist" element={<ShortlistPage />} />
        <Route path="settings/profile" element={<EditProfile />} />
        <Route path="notifications" element={<NotificationsPage />} />
        <Route
          path="radio"
          element={<External url={PLATFORMS[0].url} />}
        />
        <Route
          path="tv"
          element={<External url={PLATFORMS[1].url} />}
        />
        <Route path="*" element={<p className="center muted pad">Page not found.</p>} />
      </Route>
    </Routes>
  );
}
