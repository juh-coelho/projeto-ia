import { useState, useEffect } from "react";
import { Routes, Route, Navigate, useLocation, Link } from "react-router-dom";
import { sendPasswordResetEmail } from "firebase/auth";
import { auth } from "./firebase";
import {
  registerUser,
  loginUser,
  logoutUser,
  observeAuthState
} from "./services/authService";

import {
  createUserDocument,
  ensurePublicProfile,
  getPublicProfile
} from "./services/userService";

import AppLayout from "./components/layouts/AppLayout";
import Header from "./components/layouts/Header.jsx";
import Home from "./pages/Home";
import ProtectedRoute from "./components/auth/ProtectedRoute";
import CreateClub from "./pages/CreateClub";
import CreatePost from "./pages/CreatePost";
import ExploreClubs from "./pages/ExploreClubs";
import ClubDetails from "./pages/ClubDetails";
import ManageRequests from "./pages/ManageRequests";
import PostDetails from "./pages/PostDetails";
import Profile from "./pages/Profile";
import SearchResults from "./pages/SearchResults";

import "./App.css";

function validateStrongPassword(pwd) {
  const checks = {
    minLength: pwd.length >= 8,
    hasUpper: /[A-Z]/.test(pwd),
    hasLower: /[a-z]/.test(pwd),
    hasNumber: /\d/.test(pwd),
    hasSpecial: /[^A-Za-z0-9]/.test(pwd)
  };

  const isStrong =
    checks.minLength &&
    checks.hasUpper &&
    checks.hasLower &&
    checks.hasNumber &&
    checks.hasSpecial;

  return { checks, isStrong };
}

function App() {
  const location = useLocation();

  const isLogin = location.pathname === "/login";

  const isAuthPage =
    location.pathname === "/login" ||
    location.pathname === "/cadastro";

  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [user, setUser] = useState(null);
  const [avatarUrl, setAvatarUrl] = useState(null);
  const [authLoading, setAuthLoading] = useState(true);
  const [message, setMessage] = useState("");
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [forgotPasswordOpen, setForgotPasswordOpen] = useState(false);
  const [resetEmail, setResetEmail] = useState("");
  const [resetSending, setResetSending] = useState(false);

  const [theme, setTheme] = useState(() => {
    return localStorage.getItem("ec-theme") || "light";
  });

  useEffect(() => {
    document.documentElement.setAttribute("data-theme", theme);
    localStorage.setItem("ec-theme", theme);
  }, [theme]);

  function handleToggleTheme() {
    setTheme((prev) => (prev === "dark" ? "light" : "dark"));
  }

  // Fecha o drawer mobile automaticamente ao navegar
  useEffect(() => {
    const timeoutId = window.setTimeout(() => {
      setMobileMenuOpen(false);
    }, 0);

    return () => window.clearTimeout(timeoutId);
  }, [location.pathname, location.search]);

  useEffect(() => {
    const unsubscribe = observeAuthState((currentUser) => {
      setUser(currentUser);
      setAuthLoading(false);

      if (currentUser) {
        if (currentUser.displayName) {
          ensurePublicProfile(currentUser).catch((error) => {
            console.error("Erro ao garantir perfil público:", error);
          });
        }

        getPublicProfile(currentUser.uid)
          .then((profileData) => {
            setAvatarUrl(profileData?.photoURL || currentUser.photoURL || null);
          })
          .catch(() => {
            setAvatarUrl(currentUser.photoURL || null);
          });
      } else {
        setAvatarUrl(null);
      }
    });

    return () => unsubscribe();
  }, []);

  async function handleSendPasswordReset(event) {
    event.preventDefault();
    const targetEmail = (resetEmail || email).trim();

    if (!targetEmail) {
      setMessage(
        "Digite o e-mail da sua conta para enviar o link de recuperação."
      );
      return;
    }

    setResetSending(true);
    setMessage("");

    try {
      auth.languageCode = "pt-BR";
      await sendPasswordResetEmail(auth, targetEmail);
      setMessage(
        `Enviamos um link de redefinição de senha para ${targetEmail}. Verifique sua caixa de entrada e o spam.`
      );
    } catch (error) {
      console.error("Erro ao enviar e-mail de recuperação:", error);
      if (
        error.code === "auth/user-not-found" ||
        error.code === "auth/invalid-email"
      ) {
        setMessage("Informe um endereço de e-mail válido.");
      } else if (error.code === "auth/too-many-requests") {
        setMessage(
          "Muitas tentativas seguidas. Aguarde alguns minutos e tente novamente."
        );
      } else {
        setMessage("Não foi possível enviar o e-mail de recuperação agora.");
      }
    } finally {
      setResetSending(false);
    }
  }

  async function handleSubmit(event) {
    event.preventDefault();
    setMessage("");

    try {
      if (isLogin) {
        const loggedUser = await loginUser(email, password);

        await ensurePublicProfile(loggedUser);

        setUser(loggedUser);
        setMessage("Login realizado com sucesso!");
      } else {
        const { isStrong } = validateStrongPassword(password);
        if (!isStrong) {
          setMessage(
            "Escolha uma senha forte com pelo menos 8 caracteres, letra maiúscula, minúscula, número e caractere especial."
          );
          return;
        }

        const newUser = await registerUser(name, email, password);

        await createUserDocument(newUser);

        setUser(newUser);
        setMessage("Conta criada com sucesso!");
      }

      setName("");
      setEmail("");
      setPassword("");
    } catch (error) {
      console.error(error);

      if (error.code === "auth/invalid-credential") {
        setMessage(
          "E-mail ou senha incorretos. Confira seus dados e tente novamente."
        );
      } else if (error.code === "auth/user-not-found") {
        setMessage("Não encontramos uma conta com esse e-mail.");
      } else if (error.code === "auth/wrong-password") {
        setMessage("Senha incorreta. Tente novamente.");
      } else if (error.code === "auth/email-already-in-use") {
        setMessage("Este e-mail já está cadastrado.");
      } else if (error.code === "auth/weak-password") {
        setMessage("A senha precisa ter pelo menos 6 caracteres.");
      } else {
        setMessage("Não foi possível realizar a operação. Tente novamente.");
      }
    }
  }

  async function handleLogout() {
    try {
      await logoutUser();
      setUser(null);
      setAvatarUrl(null);
      setMessage("");
    } catch (error) {
      setMessage("Erro ao sair: " + error.message);
    }
  }

  if (authLoading) {
    return <p>Carregando...</p>;
  }

  return (
    <>
      <Header
        user={user}
        avatarUrl={avatarUrl}
        onLogout={handleLogout}
        theme={theme}
        onToggleTheme={handleToggleTheme}
        onOpenMobileMenu={() => setMobileMenuOpen(true)}
      />

      <Routes>
        {/* Telas de autenticação fora do AppLayout */}
        <Route
          path="/:authPage"
          element={
            !isAuthPage ? (
              <Navigate to="/" />
            ) : user ? (
              <Navigate to="/" />
            ) : (
              <main className="auth-page">
                <h1>{isLogin ? "Entrar" : "Criar conta"}</h1>

                <form onSubmit={handleSubmit}>
                  {!isLogin && (
                    <input
                      type="text"
                      placeholder="Nome"
                      value={name}
                      onChange={(event) => setName(event.target.value)}
                      required
                    />
                  )}

                  <input
                    type="email"
                    placeholder="E-mail"
                    value={email}
                    onChange={(event) => {
                      setEmail(event.target.value);
                      if (!resetEmail) setResetEmail(event.target.value);
                    }}
                    required
                  />

                  <input
                    type="password"
                    placeholder="Senha"
                    value={password}
                    onChange={(event) => setPassword(event.target.value)}
                    minLength={isLogin ? 6 : 8}
                    required
                  />

                  {!isLogin &&
                    (() => {
                      const { checks } = validateStrongPassword(password);
                      return (
                        <ul className="password-requirements">
                          <li className={checks.minLength ? "is-ok" : ""}>
                            Pelo menos 8 caracteres
                          </li>
                          <li className={checks.hasUpper ? "is-ok" : ""}>
                            Uma letra maiúscula (A-Z)
                          </li>
                          <li className={checks.hasLower ? "is-ok" : ""}>
                            Uma letra minúscula (a-z)
                          </li>
                          <li className={checks.hasNumber ? "is-ok" : ""}>
                            Pelo menos um número (0-9)
                          </li>
                          <li className={checks.hasSpecial ? "is-ok" : ""}>
                            Um caractere especial (!@#$%...)
                          </li>
                        </ul>
                      );
                    })()}

                  <button type="submit">
                    {isLogin ? "Entrar" : "Cadastrar"}
                  </button>
                </form>

                {isLogin && (
                  <div className="forgot-password-box">
                    <button
                      type="button"
                      className="forgot-password-toggle"
                      onClick={() => {
                        setForgotPasswordOpen((prev) => !prev);
                        setResetEmail((prev) => prev || email);
                        setMessage("");
                      }}
                    >
                      {forgotPasswordOpen
                        ? "Fechar recuperação de senha"
                        : "Esqueci minha senha"}
                    </button>

                    {forgotPasswordOpen && (
                      <form
                        className="forgot-password-form"
                        onSubmit={handleSendPasswordReset}
                      >
                        <input
                          type="email"
                          placeholder="E-mail para receber o link"
                          value={resetEmail}
                          onChange={(event) => setResetEmail(event.target.value)}
                          required
                        />
                        <button type="submit" disabled={resetSending}>
                          {resetSending
                            ? "Enviando..."
                            : "Enviar e-mail de recuperação"}
                        </button>
                      </form>
                    )}
                  </div>
                )}

                {message && <p className="auth-message">{message}</p>}

                <Link
                  to={isLogin ? "/cadastro" : "/login"}
                  onClick={() => {
                    setMessage("");
                    setForgotPasswordOpen(false);
                  }}
                >
                  {isLogin ? "Cadastre-se" : "Fazer login"}
                </Link>
              </main>
            )
          }
        />

        {/* Rotas principais com Header + Sidebar recolhível / Drawer mobile */}
        <Route
          element={
            <AppLayout
              user={user}
              mobileMenuOpen={mobileMenuOpen}
              onCloseMobileMenu={() => setMobileMenuOpen(false)}
            />
          }
        >
          <Route path="/" element={<Home user={user} />} />

          <Route path="/explorar" element={<ExploreClubs user={user} />} />

          <Route path="/buscar" element={<SearchResults user={user} />} />

          <Route path="/clube/:clubId" element={<ClubDetails user={user} />} />

          <Route
            path="/clube/:clubId/nova-publicacao"
            element={
              <ProtectedRoute user={user}>
                <CreatePost user={user} />
              </ProtectedRoute>
            }
          />

          <Route
            path="/clube/:clubId/post/:postId"
            element={<PostDetails user={user} />}
          />

          <Route
            path="/clube/:clubId/solicitacoes"
            element={
              <ProtectedRoute user={user}>
                <ManageRequests />
              </ProtectedRoute>
            }
          />

          <Route
            path="/criar-clube"
            element={
              <ProtectedRoute user={user}>
                <CreateClub user={user} />
              </ProtectedRoute>
            }
          />

          <Route
            path="/notificacoes"
            element={
              <ProtectedRoute user={user}>
                <main className="club-details">
                  <div className="editorial-shell">
                    <h1>Notificações</h1>
                    <p className="editorial-state">
                      Nenhuma notificação nova por enquanto.
                    </p>
                  </div>
                </main>
              </ProtectedRoute>
            }
          />

          <Route
            path="/perfil"
            element={
              <ProtectedRoute user={user}>
                <Profile user={user} onAvatarChange={setAvatarUrl} />
              </ProtectedRoute>
            }
          />

          <Route
            path="/pessoas"
            element={
              <main className="club-details">
                <div className="editorial-shell">
                  <h1>Pessoas</h1>
                  <p className="editorial-state">
                    Diretório de membros da comunidade em breve.
                  </p>
                </div>
              </main>
            }
          />
        </Route>
      </Routes>
    </>
  );
}

export default App;