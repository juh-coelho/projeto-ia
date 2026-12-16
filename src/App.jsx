
import { useState, useEffect } from "react";
import { Routes, Route, Navigate, useLocation, Link } from "react-router-dom";

import {
  registerUser,
  loginUser,
  logoutUser,
  observeAuthState
} from "./services/authService";

import {
  createUserDocument,
  ensurePublicProfile
} from "./services/userService";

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

import "./App.css";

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
  const [authLoading, setAuthLoading] = useState(true);
  const [message, setMessage] = useState("");

  useEffect(() => {
    const unsubscribe = observeAuthState((currentUser) => {
      setUser(currentUser);
      setAuthLoading(false);

      if (currentUser && currentUser.displayName) {
        ensurePublicProfile(currentUser).catch((error) => {
          console.error("Erro ao garantir perfil público:", error);
        });
      }
    });

    return () => unsubscribe();
  }, []);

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
        setMessage("E-mail ou senha incorretos. Confira seus dados e tente novamente.");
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
      <Header user={user} onLogout={handleLogout} />

      <Routes>
        <Route path="/" element={<Home />} />

        <Route
          path="/:authPage"
          element={
            !isAuthPage ? (
              <Navigate to="/" />
            ) : user ? (
              <Navigate to="/" />
            ) : (
              <main>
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
                    onChange={(event) => setEmail(event.target.value)}
                    required
                  />

                  <input
                    type="password"
                    placeholder="Senha"
                    value={password}
                    onChange={(event) => setPassword(event.target.value)}
                    minLength={6}
                    required
                  />

                  <button type="submit">
                    {isLogin ? "Entrar" : "Cadastrar"}
                  </button>
                </form>

                {message && (
                  <p className="auth-message">{message}</p>
                )}

                <Link
                  to={isLogin ? "/cadastro" : "/login"}
                  onClick={() => setMessage("")}
                >
                  {isLogin ? "Cadastre-se" : "Fazer login"}
                </Link>
              </main>
            )
          }
        />

        <Route
          path="/explorar"
          element={<ExploreClubs user={user} />}
        />

        <Route
          path="/clube/:clubId"
          element={<ClubDetails user={user} />}
        />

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
          path="/perfil"
          element={
            <ProtectedRoute user={user}>
              <Profile user={user} />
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
      </Routes>
    </>
  );
}

export default App;
