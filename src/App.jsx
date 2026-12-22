import React, { Suspense, lazy } from 'react';
import { BrowserRouter as Router, Routes, Route } from 'react-router-dom';
import { AuthProvider } from './context/AuthContext';
import { SiteBrandingProvider } from './context/SiteBrandingContext';
import ProtectedRoute from './components/ProtectedRoute';
import './styles/App.css';
import { OfflineBanner } from './components/PwaBits';
import AnnouncementBanner from './components/AnnouncementBanner';

const TimerControlPage = lazy(() => import('./TimerControlPage'));
// The settings page is three tabs on three URLs (R24 D153); one component
// stays mounted across the three so unsaved template edits survive a switch.
const SettingsPage = lazy(() => import('./settings/SettingsPage'));
const LoginPage = lazy(() => import('./LoginPage'));
// Post-login steps (privacy notice, mandatory two-step setup). Its own guard:
// no session → /login, nothing owed → the original destination.
const GatePage = lazy(() => import('./GatePage'));
// Password recovery and email verification (R23): public routes like /login.
// The reset and verify pages read their one-time token from the query string;
// the verify page handles the missing session itself instead of redirecting.
const PasswordRecoveryPage = lazy(() => import('./PasswordRecoveryPage'));
const ResetPasswordPage = lazy(() => import('./ResetPasswordPage'));
const EmailVerifyPage = lazy(() => import('./EmailVerifyPage'));
// The admin console is an AppBar shell with a card home page and six area
// pages (R25 D206/D207); the layout route keeps the shell mounted while the
// pages load their own data — the home reads A10, each area only its own.
const AdminLayout = lazy(() => import('./components/admin/AdminLayout'));
const AdminHome = lazy(() => import('./components/admin/AdminHome'));
const AdminUsersArea = lazy(() => import('./components/admin/UsersArea'));
const AdminTemplatesArea = lazy(() => import('./components/admin/TemplatesArea'));
const AdminAnnouncementsArea = lazy(() => import('./components/admin/AnnouncementsArea'));
const AdminMailArea = lazy(() => import('./components/admin/MailArea'));
const AdminAuditArea = lazy(() => import('./components/admin/AuditArea'));
const AdminSettingsArea = lazy(() => import('./components/admin/SettingsArea'));
const TimerDisplayPage = lazy(() => import('./TimerDisplayPage'));
const RecordsPage = lazy(() => import('./RecordsPage'));
const RecordDetailPage = lazy(() => import('./RecordDetailPage'));
const GalleryPage = lazy(() => import('./GalleryPage'));
const StatusPage = lazy(() => import('./components/StatusPage'));

function App() {
    return (
        <AuthProvider>
            <Router basename={import.meta.env.BASE_URL}>
                {/* Site branding (R26): one anonymous read at the app root,
                    its nested theme provider is the one the whole tree sees. */}
                <SiteBrandingProvider>
                <div className="App">
                    <OfflineBanner />
                    <AnnouncementBanner />
                    <Suspense fallback={null}>
                        <Routes>
                            <Route path="/login" element={<LoginPage />} />
                            <Route path="/gate" element={<GatePage />} />
                            <Route path="/forgot-password" element={<PasswordRecoveryPage />} />
                            <Route path="/reset-password" element={<ResetPasswordPage />} />
                            <Route path="/verify-email" element={<EmailVerifyPage />} />
                            <Route path="/display/:token" element={<TimerDisplayPage />} />
                            <Route path="/gallery" element={<GalleryPage />} />
                            <Route path="/gallery/:id" element={<GalleryPage />} />
                            <Route
                                path="/"
                                element={(
                                    <ProtectedRoute>
                                        <TimerControlPage />
                                    </ProtectedRoute>
                                )}
                            />
                            <Route
                                path="/settings"
                                element={(
                                    <ProtectedRoute>
                                        <SettingsPage />
                                    </ProtectedRoute>
                                )}
                            />
                            <Route
                                path="/settings/timer"
                                element={(
                                    <ProtectedRoute>
                                        <SettingsPage />
                                    </ProtectedRoute>
                                )}
                            />
                            <Route
                                path="/settings/account"
                                element={(
                                    <ProtectedRoute>
                                        <SettingsPage />
                                    </ProtectedRoute>
                                )}
                            />
                            <Route
                                path="/records"
                                element={(
                                    <ProtectedRoute>
                                        <RecordsPage />
                                    </ProtectedRoute>
                                )}
                            />
                            <Route
                                path="/records/:id"
                                element={(
                                    <ProtectedRoute>
                                        <RecordDetailPage />
                                    </ProtectedRoute>
                                )}
                            />
                            {/* /admin is the card home page itself, in place —
                                old links land there without a redirect (D206). */}
                            <Route
                                path="/admin"
                                element={(
                                    <ProtectedRoute adminOnly>
                                        <AdminLayout />
                                    </ProtectedRoute>
                                )}
                            >
                                <Route index element={<AdminHome />} />
                                <Route path="users" element={<AdminUsersArea />} />
                                <Route path="templates" element={<AdminTemplatesArea />} />
                                <Route path="announcements" element={<AdminAnnouncementsArea />} />
                                <Route path="mail" element={<AdminMailArea />} />
                                <Route path="audit" element={<AdminAuditArea />} />
                                <Route path="settings" element={<AdminSettingsArea />} />
                            </Route>
                            <Route path="*" element={<StatusPage variant="notFound" />} />
                        </Routes>
                    </Suspense>
                </div>
                </SiteBrandingProvider>
            </Router>
        </AuthProvider>
    );
}

export default App;
