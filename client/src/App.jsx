import { lazy, Suspense } from 'react';
import { Routes, Route } from 'react-router-dom';
import Layout from './components/Layout.jsx';
import Curtain from './components/Curtain.jsx';
import { Protected } from './auth.jsx';
import { Loading } from './components/States.jsx';
import Home from './pages/Home.jsx';
import Catalog from './pages/Catalog.jsx';
import NotFound from './pages/NotFound.jsx';
import { Requests, CollectionList, CollectionPage } from './pages/Community.jsx';
import { Login, Register, Forgot, Reset, Verify } from './pages/Auth.jsx';

// kamroq ochiladigan sahifalar alohida yuklanadi (tezlik uchun)
const Movie = lazy(() => import('./pages/Movie.jsx'));
const Profile = lazy(() => import('./pages/Profile.jsx'));
const Notifications = lazy(() => import('./pages/Notifications.jsx'));
const About = lazy(() => import('./pages/About.jsx'));
const Admin = lazy(() => import('./admin/Admin.jsx'));

export default function App() {
  const guard = (element, admin) => <Protected admin={admin}>{element}</Protected>;
  return (
    <Layout>
      <Curtain />
      <Suspense fallback={<Loading />}>
        <Routes>
          <Route path="/" element={<Home />} />
          <Route path="/movies" element={<Catalog />} />
          <Route path="/movies/:slug" element={<Movie />} />
          <Route path="/about" element={<About />} />
          <Route path="/requests" element={<Requests />} />
          <Route path="/collections" element={<CollectionList />} />
          <Route path="/collections/:slug" element={<CollectionPage />} />
          <Route path="/login" element={<Login />} />
          <Route path="/register" element={<Register />} />
          <Route path="/forgot-password" element={<Forgot />} />
          <Route path="/reset-password" element={<Reset />} />
          <Route path="/verify-email" element={<Verify />} />
          <Route path="/profile/:tab?" element={guard(<Profile />)} />
          <Route path="/favorites" element={guard(<Profile only="favorites" />)} />
          <Route path="/notifications" element={guard(<Notifications />)} />
          <Route path="/admin/:section?" element={guard(<Admin />, true)} />
          <Route path="*" element={<NotFound />} />
        </Routes>
      </Suspense>
    </Layout>
  );
}
