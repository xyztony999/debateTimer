import React, { Suspense, lazy } from 'react';
import { BrowserRouter as Router, Routes, Route } from 'react-router-dom';
import { AuthProvider } from './context/AuthContext';
import ProtectedRoute from './components/ProtectedRoute';
import './styles/App.css';
import { OfflineBanner } from './components/PwaBits';
import AnnouncementBanner from './components/AnnouncementBanner';

const TimerControlPage = lazy(() => import('./TimerControlPage'));
const SettingsPage = lazy(() => import('./DebateSetting'));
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
const AdminPage = lazy(() => import('./AdminPage'));
const TimerDisplayPage = lazy(() => import('./TimerDisplayPage'));
const RecordsPage = lazy(() => import('./RecordsPage'));
const RecordDetailPage = lazy(() => import('./RecordDetailPage'));
const GalleryPage = lazy(() => import('./GalleryPage'));
const StatusPage = lazy(() => import('./components/StatusPage'));

function App() {
    return (
        <AuthProvider>
            <Router basename={import.meta.env.BASE_URL}>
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
                            <Route
                                path="/admin"
                                element={(
                                    <ProtectedRoute adminOnly>
                                        <AdminPage />
                                    </ProtectedRoute>
                                )}
                            />
                            <Route path="*" element={<StatusPage variant="notFound" />} />
                        </Routes>
                    </Suspense>
                </div>
            </Router>
        </AuthProvider>
    );
}

export default App;
