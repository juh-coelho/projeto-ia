import { useState, useEffect, useRef, useMemo } from "react";
import { useParams, Link, useSearchParams } from "react-router-dom";
import { useNotify } from "../context/NotifyContext";

import {
  getClubById,
  getClubMembers,
  getClubMembership,
  requestToJoinClub,
  hasPendingJoinRequest,
  joinPublicClub,
  leaveClub,
  getClubCycles,
  createClubCycle,
  updateClubCycle,
  deleteClubCycle,
  updateClubPhoto
} from "../services/clubService";

import ImageCropper from "../components/common/ImageCropper";
import {
  ACCEPTED_IMAGE_TYPES,
  AVATAR_OUTPUT,
  MAX_AVATAR_LENGTH,
  readFileAsDataUrl,
  validateImageFile
} from "../utils/imageUtils";
import ClubAvatar from "../components/ClubAvatar";
import {
  getClubPosts,
  getAllClubPosts,
  getPostComments,
  deleteClubPost,
  togglePinPost,
  toggleFeaturePost,
  getUserLikedPostIds
} from "../services/postService";

import "./ClubPosts.css";

import PostOptionsMenu from "../components/PostOptionsMenu";
import FormattedContent from "../components/FormattedContent";
import LikeButton from "../components/LikeButton";
import PollBlock from "../components/PollBlock";

const DAY_MS = 1000 * 60 * 60 * 24;

function toDateObj(timestamp) {
  if (!timestamp) return null;
  if (typeof timestamp.toDate === "function") return timestamp.toDate();
  if (timestamp instanceof Date) return timestamp;
  const parsed = new Date(timestamp);
  return Number.isNaN(parsed.getTime()) ? null : parsed;
}

function formatDate(timestamp) {
  const date = toDateObj(timestamp);
  if (!date) return "Data não disponível";
  return date.toLocaleDateString("pt-BR");
}

function formatDateInput(timestamp) {
  const date = toDateObj(timestamp);
  if (!date) return "";

  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, "0");
  const day = String(date.getDate()).padStart(2, "0");

  return `${year}-${month}-${day}`;
}

function formatDateTime(timestamp) {
  const date = toDateObj(timestamp);
  if (!date) return "Agora mesmo";

  return date.toLocaleString("pt-BR", {
    dateStyle: "short",
    timeStyle: "short"
  });
}

function formatRole(role) {
  if (role === "admin") return "Administrador";
  return "Membro";
}

function formatCycleStatus(status) {
  if (status === "active") return "Em andamento";
  if (status === "scheduled") return "Agendado";
  if (status === "finished") return "Encerrado";
  return "";
}

function isValidHttpUrl(value) {
  const trimmed = String(value || "").trim();
  if (!trimmed) return false;

  try {
    const parsed = new URL(trimmed);
    return parsed.protocol === "http:" || parsed.protocol === "https:";
  } catch {
    return false;
  }
}

function getCycleCoverSrc(cycle) {
  if (!cycle) return "";
  const raw =
    cycle.coverImageUrl ||
    cycle.coverUrl ||
    cycle.imageUrl ||
    cycle.cover ||
    "";
  return String(raw).trim();
}

function getInitials(name = "") {
  const parts = String(name || "")
    .replace(/^@/, "")
    .trim()
    .split(/\s+/)
    .filter(Boolean);

  if (parts.length === 0) return "EC";
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return `${parts[0][0]}${parts[parts.length - 1][0]}`.toUpperCase();
}

function getCycleTimelineInfo(activeCycle, upcomingCycles = []) {
  const now = new Date();

  if (activeCycle) {
    const start = toDateObj(activeCycle.startAt);
    const end = toDateObj(activeCycle.endAt);

    if (start && end && end > start) {
      const totalDays = Math.max(1, Math.round((end - start) / DAY_MS));
      const elapsedDays = Math.min(
        totalDays,
        Math.max(1, Math.floor((now - start) / DAY_MS) + 1)
      );
      const remainingDays = Math.max(0, Math.ceil((end - now) / DAY_MS));
      const progressPercent = Math.min(
        100,
        Math.max(0, Math.round(((now - start) / (end - start)) * 100))
      );

      return {
        mode: "active",
        cycle: activeCycle,
        totalDays,
        elapsedDays,
        remainingDays,
        progressPercent
      };
    }

    return {
      mode: "active",
      cycle: activeCycle,
      totalDays: null,
      elapsedDays: null,
      remainingDays: null,
      progressPercent: 50
    };
  }

  const nextUpcoming = [...upcomingCycles]
    .map((c) => ({ cycle: c, start: toDateObj(c.startAt) }))
    .filter((item) => Boolean(item.start))
    .sort((a, b) => a.start - b.start)[0];

  if (nextUpcoming) {
    const daysUntilStart = Math.max(
      0,
      Math.ceil((nextUpcoming.start - now) / DAY_MS)
    );
    return {
      mode: "upcoming",
      cycle: nextUpcoming.cycle,
      daysUntilStart
    };
  }

  return { mode: "empty", cycle: null };
}

function ClubDetails({ user }) {
  const { clubId } = useParams();
  const [searchParams, setSearchParams] = useSearchParams();
  const notify = useNotify();

  const [confirmModal, setConfirmModal] = useState(null);
  const [confirmLoading, setConfirmLoading] = useState(false);

  const [club, setClub] = useState(null);
  const [members, setMembers] = useState([]);
  const [membership, setMembership] = useState(null);
  const [isMember, setIsMember] = useState(false);
  const [hasPendingRequest, setHasPendingRequest] = useState(false);

  const [posts, setPosts] = useState([]);
  const [likedPostIds, setLikedPostIds] = useState(() => new Set());
  const [cycles, setCycles] = useState([]);

  const [selectedAreaType, setSelectedAreaType] = useState("general");
  const [selectedCycleId, setSelectedCycleId] = useState(null);

  const [openDropdown, setOpenDropdown] = useState(null);
  const [sortAscending, setSortAscending] = useState(false);
  const [postFilter, setPostFilter] = useState("all");
  const [tabSearch, setTabSearch] = useState("");
  const [membersModalOpen, setMembersModalOpen] = useState(false);
  const [aboutModalOpen, setAboutModalOpen] = useState(false);

  const [loading, setLoading] = useState(true);
  const [actionLoading, setActionLoading] = useState(false);
  const [cropSrc, setCropSrc] = useState(null);

  // Formulário de criação de ciclo
  const [showCreateCycleForm, setShowCreateCycleForm] = useState(false);
  const [cycleTitle, setCycleTitle] = useState("");
  const [cycleDescription, setCycleDescription] = useState("");
  const [cycleCoverImageUrl, setCycleCoverImageUrl] = useState("");
  const [cycleStartAt, setCycleStartAt] = useState("");
  const [cycleEndAt, setCycleEndAt] = useState("");

  // Formulário de edição de ciclo
  const [editingCycleId, setEditingCycleId] = useState(null);
  const [editCycleTitle, setEditCycleTitle] = useState("");
  const [editCycleDescription, setEditCycleDescription] = useState("");
  const [editCycleCoverImageUrl, setEditCycleCoverImageUrl] = useState("");
  const [editCycleStartAt, setEditCycleStartAt] = useState("");
  const [editCycleEndAt, setEditCycleEndAt] = useState("");

  const [brokenCoverIds, setBrokenCoverIds] = useState({});
  const dropdownsContainerRef = useRef(null);
  const photoInputRef = useRef(null);

  const isCreator = Boolean(user && club?.creatorId === user.uid);
  const myRole = isCreator ? "admin" : membership?.role;
  const isAdmin = myRole === "admin";
  const isArchived = club?.status === "archived";

  const globalClubQuery = (searchParams.get("q") || "").trim();

  function handleClearGlobalSearch() {
    const nextParams = new URLSearchParams(searchParams);
    nextParams.delete("q");
    setSearchParams(nextParams, { replace: true });
  }

  function markCoverAsBroken(key) {
    setBrokenCoverIds((prev) => ({ ...prev, [key]: true }));
  }

  function handlePollUpdated(postId, updatedPoll) {
    setPosts((prev) =>
      prev.map((item) =>
        item.id === postId ? { ...item, poll: updatedPoll } : item
      )
    );
  }

  useEffect(() => {
    function handleOutsideClick(event) {
      if (
        dropdownsContainerRef.current &&
        !dropdownsContainerRef.current.contains(event.target)
      ) {
        setOpenDropdown(null);
      }
    }

    document.addEventListener("mousedown", handleOutsideClick);
    return () => document.removeEventListener("mousedown", handleOutsideClick);
  }, []);

  async function attachCommentCounts(postsList) {
    if (!Array.isArray(postsList) || postsList.length === 0) return [];
    try {
      return await Promise.all(
        postsList.map(async (post) => {
          try {
            const postComments = await getPostComments(post.id, clubId);
            const realCount = Array.isArray(postComments)
              ? postComments.length
              : 0;
            return {
              ...post,
              commentsCount: Math.max(
                realCount,
                Number(post.commentsCount) || 0
              )
            };
          } catch {
            return {
              ...post,
              commentsCount: Number(post.commentsCount) || 0
            };
          }
        })
      );
    } catch (error) {
      console.error("Erro ao contar comentários do clube:", error);
      return postsList.map((post) => ({
        ...post,
        commentsCount: Number(post.commentsCount) || 0
      }));
    }
  }

  async function syncLikedPosts(postsList) {
    if (
      user?.uid &&
      Array.isArray(postsList) &&
      postsList.length > 0 &&
      typeof getUserLikedPostIds === "function"
    ) {
      const likedSet = await getUserLikedPostIds(
        user.uid,
        postsList.map((p) => p.id)
      );
      setLikedPostIds(likedSet);
    } else {
      setLikedPostIds(new Set());
    }
  }

  async function loadPosts(areaType, cycleId = null, searchAllClub = false) {
    try {
      const rawPosts =
        searchAllClub && typeof getAllClubPosts === "function"
          ? await getAllClubPosts(clubId)
          : await getClubPosts(clubId, areaType, cycleId);
      const postsList = await attachCommentCounts(rawPosts);
      setPosts(postsList);
      await syncLikedPosts(postsList);
    } catch (error) {
      console.error("Erro ao carregar publicações:", error);
      setPosts([]);
      setLikedPostIds(new Set());
      notify.error("Não foi possível carregar as publicações.");
    }
  }

  async function loadClubData(preferredArea = null) {
    setLoading(true);

    // 1. Busca os dados públicos do clube isoladamente
    let clubData = null;
    try {
      clubData = await getClubById(clubId);
      setClub(clubData);
    } catch (error) {
      console.error("Erro ao buscar dados públicos do clube:", error);
      setClub(null);
      setMembers([]);
      setMembership(null);
      setIsMember(false);
      setPosts([]);
      setCycles([]);
      setLoading(false);
      return;
    }

    if (!clubData) {
      setMembers([]);
      setMembership(null);
      setIsMember(false);
      setPosts([]);
      setCycles([]);
      setLoading(false);
      return;
    }

    // 2. Verifica vínculo do usuário (se logado)
    let userMembership = null;
    if (user?.uid) {
      try {
        userMembership = await getClubMembership(clubId, user.uid);
      } catch (error) {
        console.error("Erro ao verificar membro:", error);
      }
    }

    const userIsMember =
      Boolean(userMembership) ||
      Boolean(user?.uid && clubData.creatorId === user.uid);

    setMembership(userMembership);
    setIsMember(userIsMember);

    // 3. Verifica se há solicitação pendente (clube privado + não-membro logado)
    if (user?.uid && clubData.visibility === "private" && !userIsMember) {
      try {
        const pending = await hasPendingJoinRequest(clubId, user.uid);
        setHasPendingRequest(pending);
      } catch (error) {
        console.error("Erro ao verificar solicitação pendente:", error);
        setHasPendingRequest(false);
      }
    } else {
      setHasPendingRequest(false);
    }

    setBrokenCoverIds({});

    // 4. Se for clube privado e não-membro (logado ou não), para aqui
    const canAccessInternalContent =
      clubData.visibility === "public" || userIsMember;

    if (!canAccessInternalContent) {
      setMembers([]);
      setCycles([]);
      setPosts([]);
      setLoading(false);
      return;
    }

    // 5. Carrega conteúdo interno (público ou membro)
    try {
      const membersList = await getClubMembers(clubId);
      setMembers(membersList);
    } catch (error) {
      console.error("Erro ao carregar membros:", error);
      setMembers([]);
    }

    try {
      let loadedCycles = [];
      if (clubData.format === "cycles") {
        loadedCycles = await getClubCycles(clubId);
      }
      setCycles(loadedCycles);

      let areaType = preferredArea?.areaType || selectedAreaType;
      let cycleId =
        preferredArea !== null
          ? preferredArea.cycleId || null
          : selectedCycleId;

      const hasAreaInUrl = !preferredArea && searchParams.has("area");
      const requestedArea = searchParams.get("area");
      const requestedCycleId = searchParams.get("cycleId");

      if (hasAreaInUrl) {
        areaType = requestedArea;
        cycleId = requestedCycleId;
      }

      if (clubData.format === "cycles") {
        const selectedCycleExists = loadedCycles.some(
          (cycle) => cycle.id === cycleId
        );

        if (areaType === "cycle" && !selectedCycleExists) {
          areaType = "general";
          cycleId = null;
        }

        if (!preferredArea && !hasAreaInUrl && !cycleId) {
          const activeCycle = loadedCycles.find(
            (cycle) => cycle.status === "active"
          );

          if (activeCycle) {
            areaType = "cycle";
            cycleId = activeCycle.id;
          } else {
            areaType = "general";
          }
        }

        if (areaType !== "cycle") {
          areaType = "general";
          cycleId = null;
        }
      } else {
        areaType = "general";
        cycleId = null;
      }

      setSelectedAreaType(areaType);
      setSelectedCycleId(cycleId);

      const nextParams = new URLSearchParams(searchParams);
      nextParams.set("area", areaType);
      if (areaType === "cycle" && cycleId) {
        nextParams.set("cycleId", cycleId);
      } else {
        nextParams.delete("cycleId");
      }

      if (nextParams.toString() !== searchParams.toString()) {
        setSearchParams(nextParams, { replace: true });
      }

      const currentTopQuery = (searchParams.get("q") || "").trim();
      const rawPosts =
        currentTopQuery && typeof getAllClubPosts === "function"
          ? await getAllClubPosts(clubId)
          : await getClubPosts(clubId, areaType, cycleId);
      const postsList = await attachCommentCounts(rawPosts);
      setPosts(postsList);
      await syncLikedPosts(postsList);
    } catch (error) {
      console.error("Erro ao carregar conteúdo interno do clube:", error);
      setPosts([]);
      setLikedPostIds(new Set());
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    setEditingCycleId(null);
    setShowCreateCycleForm(false);
    setOpenDropdown(null);
    setPostFilter("all");
    setTabSearch("");
    setConfirmModal(null);
    loadClubData();
  }, [clubId, user]);

  useEffect(() => {
    if (!club) return;
    const canSeePosts = club.visibility === "public" || isMember;
    if (!canSeePosts) return;
    loadPosts(selectedAreaType, selectedCycleId, Boolean(globalClubQuery));
  }, [globalClubQuery]);

  async function handleSelectArea(areaType, cycleId = null) {
    setSelectedAreaType(areaType);
    setSelectedCycleId(cycleId);
    setEditingCycleId(null);
    setOpenDropdown(null);
    setPostFilter("all");
    setTabSearch("");

    const nextParams = new URLSearchParams(searchParams);
    nextParams.set("area", areaType);
    if (areaType === "cycle" && cycleId) {
      nextParams.set("cycleId", cycleId);
    } else {
      nextParams.delete("cycleId");
    }
    setSearchParams(nextParams);

    await loadPosts(areaType, cycleId, Boolean(globalClubQuery));
  }

  async function handleJoin() {
    if (!user) {
      notify.warning("Inicie sessão para solicitar entrada neste clube.");
      return;
    }

    setActionLoading(true);

    try {
      if (club.visibility === "public") {
        await joinPublicClub(clubId, user);
        notify.success("Você entrou no clube!");
        await loadClubData();
      } else {
        await requestToJoinClub(clubId, user);
        setHasPendingRequest(true);
        notify.success("Seu pedido de entrada foi enviado!");
      }
    } catch (error) {
      console.error(error);
      notify.error(error.message || "Não foi possível concluir a ação.");
    } finally {
      setActionLoading(false);
    }
  }

  async function handleToggleFeature(post) {
    try {
      await toggleFeaturePost(post.id, post.isFeatured);
      await loadPosts(
        selectedAreaType,
        selectedCycleId,
        Boolean(globalClubQuery)
      );
      notify.success(
        post.isFeatured
          ? "Destaque removido da publicação."
          : "Publicação destacada!"
      );
    } catch (error) {
      console.error("Erro ao destacar publicação:", error);
      notify.error("Não foi possível atualizar o destaque.");
    }
  }

  async function handleLeave() {
    if (!user) return;

    setActionLoading(true);

    try {
      await leaveClub(clubId, user);
      notify.info("Você saiu do clube.");
      await loadClubData();
    } catch (error) {
      console.error(error);
      notify.error(error.message || "Não foi possível sair do clube.");
    } finally {
      setActionLoading(false);
    }
  }

  async function handlePhotoChange(event) {
    const file = event.target.files?.[0];
    event.target.value = "";
    if (!file) return;

    try {
      validateImageFile(file);
      setCropSrc(await readFileAsDataUrl(file));
    } catch (error) {
      notify.error(error.message || "Imagem inválida.");
    }
  }

  async function handleCropConfirm(dataUrl) {
    try {
      await updateClubPhoto(clubId, dataUrl);
      setClub((current) => ({ ...current, photoURL: dataUrl }));
      notify.success("Foto do clube atualizada.");
      setCropSrc(null);
    } catch (error) {
      console.error("Erro ao salvar foto:", error);
      notify.error("Não foi possível salvar a imagem. Tente novamente.");
      throw new Error("Não foi possível salvar a imagem. Tente novamente.");
    }
  }

  async function handleRemovePhoto() {
    try {
      await updateClubPhoto(clubId, null);
      setClub((current) => ({ ...current, photoURL: null }));
      notify.info("Foto do clube removida.");
    } catch (error) {
      console.error("Erro ao remover foto:", error);
      notify.error("Não foi possível remover a foto.");
    }
  }

  function handleDeletePost(post) {
    setConfirmModal({
      eyebrow: "PUBLICAÇÃO",
      title: "Excluir publicação",
      description:
        "Tem certeza de que deseja excluir esta publicação e os respectivos comentários?",
      confirmLabel: "Excluir publicação",
      onConfirm: async () => {
        setConfirmLoading(true);
        try {
          await deleteClubPost(post.id, clubId);
          await loadPosts(
            selectedAreaType,
            selectedCycleId,
            Boolean(globalClubQuery)
          );
          setConfirmModal(null);
          notify.success("Publicação excluída.");
        } catch (error) {
          console.error("Erro ao eliminar publicação:", error);
          notify.error("Não foi possível eliminar a publicação.");
          setConfirmModal(null);
        } finally {
          setConfirmLoading(false);
        }
      }
    });
  }

  async function handleTogglePin(post) {
    try {
      await togglePinPost(post.id, post.isPinned);
      await loadPosts(
        selectedAreaType,
        selectedCycleId,
        Boolean(globalClubQuery)
      );
      notify.success(
        post.isPinned
          ? "Publicação desafixada."
          : "Publicação fixada no topo."
      );
    } catch (error) {
      console.error("Erro ao fixar publicação:", error);
      notify.error("Não foi possível atualizar a publicação.");
    }
  }

  async function handleCreateCycle(event) {
    event.preventDefault();

    if (!cycleTitle.trim() || !cycleStartAt || !cycleEndAt) {
      notify.warning("Preencha o nome e as datas do ciclo.");
      return;
    }

    if (cycleEndAt < cycleStartAt) {
      notify.warning(
        "A data de encerramento não pode ser anterior à de início."
      );
      return;
    }

    setActionLoading(true);

    try {
      const newCycleId = await createClubCycle(clubId, {
        title: cycleTitle.trim(),
        description: cycleDescription.trim(),
        coverImageUrl: cycleCoverImageUrl.trim(),
        startAt: cycleStartAt,
        endAt: cycleEndAt
      });

      setCycleTitle("");
      setCycleDescription("");
      setCycleCoverImageUrl("");
      setCycleStartAt("");
      setCycleEndAt("");
      setShowCreateCycleForm(false);

      await loadClubData({
        areaType: "cycle",
        cycleId: newCycleId
      });

      notify.success("Ciclo criado com sucesso!");
    } catch (error) {
      console.error("Erro ao criar ciclo:", error);
      notify.error(error.message || "Não foi possível criar o ciclo.");
    } finally {
      setActionLoading(false);
    }
  }

  function handleStartEditCycle(cycle) {
    if (!cycle) return;

    setShowCreateCycleForm(false);
    setEditingCycleId(cycle.id);
    setEditCycleTitle(cycle.title || "");
    setEditCycleDescription(cycle.description || "");
    setEditCycleCoverImageUrl(cycle.coverImageUrl || "");
    setEditCycleStartAt(formatDateInput(cycle.startAt));
    setEditCycleEndAt(formatDateInput(cycle.endAt));
  }

  async function handleUpdateCycle(event) {
    event.preventDefault();

    if (!editingCycleId) return;

    if (!editCycleTitle.trim() || !editCycleStartAt || !editCycleEndAt) {
      notify.warning("Preencha o nome e as datas do ciclo.");
      return;
    }

    if (editCycleEndAt < editCycleStartAt) {
      notify.warning(
        "A data de encerramento não pode ser anterior à de início."
      );
      return;
    }

    setActionLoading(true);

    try {
      await updateClubCycle(clubId, editingCycleId, {
        title: editCycleTitle.trim(),
        description: editCycleDescription.trim(),
        coverImageUrl: editCycleCoverImageUrl.trim(),
        startAt: editCycleStartAt,
        endAt: editCycleEndAt
      });

      const updatedId = editingCycleId;
      setEditingCycleId(null);

      await loadClubData({
        areaType: "cycle",
        cycleId: updatedId
      });

      notify.success("Ciclo atualizado com sucesso!");
    } catch (error) {
      console.error("Erro ao editar ciclo:", error);
      notify.error(error.message || "Não foi possível atualizar o ciclo.");
    } finally {
      setActionLoading(false);
    }
  }

  function handleDeleteCycle(cycle) {
    if (!cycle) return;

    setConfirmModal({
      eyebrow: "CICLOS",
      title: "Excluir ciclo",
      description: `Tem certeza de que deseja excluir o ciclo "${cycle.title}"? Esta ação só é permitida se não existirem publicações associadas a ele.`,
      confirmLabel: "Excluir ciclo",
      onConfirm: async () => {
        setConfirmLoading(true);
        setActionLoading(true);

        try {
          await deleteClubCycle(clubId, cycle.id);
          setEditingCycleId(null);

          await loadClubData({
            areaType: "general",
            cycleId: null
          });

          setConfirmModal(null);
          notify.success("Ciclo excluído com sucesso.");
        } catch (error) {
          console.error("Erro ao excluir ciclo:", error);
          notify.error(error.message || "Não foi possível excluir o ciclo.");
          setConfirmModal(null);
        } finally {
          setConfirmLoading(false);
          setActionLoading(false);
        }
      }
    });
  }

  const cycleTitleById = useMemo(() => {
    const map = new Map();
    for (const cy of cycles) {
      map.set(cy.id, cy.title);
    }
    return map;
  }, [cycles]);

  const displayedPosts = useMemo(() => {
    const topQ = globalClubQuery.toLowerCase();
    const localQ = tabSearch.trim().toLowerCase();

    const filtered = posts.filter((post) => {
      const hasSpoiler = Boolean(post.hasSpoiler);

      if (postFilter === "no-spoiler" && hasSpoiler) return false;
      if (postFilter === "spoiler" && !hasSpoiler) return false;
      if (postFilter === "pinned" && !post.isPinned) return false;
      if (postFilter === "mine" && (!user || post.authorId !== user.uid)) {
        return false;
      }

      const haystack = [
        post.title || "",
        post.content || "",
        post.authorName || "",
        post.category || "",
        ...(Array.isArray(post.tags) ? post.tags : [])
      ]
        .join(" ")
        .toLowerCase();

      if (topQ && !haystack.includes(topQ)) return false;
      if (localQ && !haystack.includes(localQ)) return false;

      return true;
    });

    return sortAscending ? [...filtered].reverse() : filtered;
  }, [posts, globalClubQuery, tabSearch, postFilter, sortAscending, user]);

  const relevantMembers = useMemo(() => {
    if (!Array.isArray(members) || members.length === 0) return [];
    const sorted = [...members].sort((a, b) => {
      const aAdmin = a.role === "admin" || a.userId === club?.creatorId ? 1 : 0;
      const bAdmin = b.role === "admin" || b.userId === club?.creatorId ? 1 : 0;
      return bAdmin - aAdmin;
    });
    return sorted.slice(0, 5);
  }, [members, club?.creatorId]);

  if (loading) {
    return (
      <main className="club-details">
        <div className="editorial-shell">
          <p className="editorial-state">Carregando clube...</p>
        </div>
      </main>
    );
  }

  if (!club) {
    return (
      <main className="club-details">
        <div className="editorial-shell">
          <p className="editorial-state">Clube não encontrado.</p>
        </div>
      </main>
    );
  }

  const canSeeMembers = club.visibility === "public" || isMember;
  const canSeePosts = club.visibility === "public" || isMember;
  const isPrivateNonMember = club.visibility === "private" && !isMember;

  const activeCycle = cycles.find((cycle) => cycle.status === "active");
  const pastCycles = cycles.filter((cycle) => cycle.status === "finished");
  const upcomingCycles = cycles.filter(
    (cycle) => cycle.status === "scheduled"
  );

  const selectedCycle = cycles.find((cycle) => cycle.id === selectedCycleId);
  const selectedPastCycle = pastCycles.find(
    (cycle) => selectedAreaType === "cycle" && cycle.id === selectedCycleId
  );
  const selectedUpcomingCycle = upcomingCycles.find(
    (cycle) => selectedAreaType === "cycle" && cycle.id === selectedCycleId
  );

  const selectedCycleCoverSrc = getCycleCoverSrc(selectedCycle);
  const hasSelectedCycleCover = Boolean(
    selectedCycleCoverSrc && !brokenCoverIds[selectedCycle?.id]
  );

  const cycleTimeline =
    canSeePosts && club.format === "cycles"
      ? getCycleTimelineInfo(activeCycle, upcomingCycles)
      : null;

  const currentAreaLabel =
    club.format === "cycles"
      ? selectedAreaType === "general"
        ? "Assuntos gerais"
        : selectedCycle?.title || "Ciclo"
      : "Publicações";

  return (
    <main className="club-details">
      <div className="editorial-shell">
        <Link to="/explorar" className="back-link">
          ← Voltar para explorar
        </Link>

        {/* Cabeçalho público do clube */}
        <section className="editorial-club-header">
          <div className="editorial-header-top">
            <div className="editorial-club-identity">
              <div className="editorial-club-badges">
                {club.category && (
                  <span className="editorial-pill">{club.category}</span>
                )}
                <span className="editorial-pill">
                  {club.visibility === "public" ? "Público" : "Privado"}
                </span>
                <span className="editorial-pill">
                  {club.format === "forum" ? "Fórum" : "Por ciclos"}
                </span>
                {isArchived && (
                  <span className="editorial-pill archived">Arquivado</span>
                )}

                {isMember && (
                  <span className="editorial-member-chip">
                    <span className="editorial-member-dot" />
                    Membro · {formatRole(myRole)}
                  </span>
                )}
              </div>

              <div className="editorial-club-hero-row">
                <div
                  className={`club-avatar-hover-wrap ${
                    isAdmin ? "is-editable" : ""
                  }`}
                >
                  <ClubAvatar
                    name={club.name}
                    photoURL={club.photoURL}
                    size={116}
                  />

                  {isAdmin && (
                    <>
                      <div className="club-avatar-overlay">
                        <button
                          type="button"
                          className="club-avatar-overlay-btn"
                          onClick={() => photoInputRef.current?.click()}
                          disabled={actionLoading}
                        >
                          {club.photoURL ? "Mudar foto" : "Adicionar foto"}
                        </button>

                        {club.photoURL && (
                          <button
                            type="button"
                            className="club-avatar-overlay-btn is-danger"
                            onClick={handleRemovePhoto}
                            disabled={actionLoading}
                          >
                            Remover
                          </button>
                        )}
                      </div>

                      <input
                        ref={photoInputRef}
                        type="file"
                        accept={ACCEPTED_IMAGE_TYPES}
                        onChange={handlePhotoChange}
                        disabled={actionLoading}
                        hidden
                      />
                    </>
                  )}
                </div>

                <div className="editorial-club-hero-text">
                  <h1>{club.name}</h1>
                  <p className="editorial-club-description">
                    {club.description}
                  </p>

                  {!isPrivateNonMember && (
                    <div className="editorial-club-meta">
                      {canSeeMembers && (
                        <span>
                          {members.length}{" "}
                          {members.length === 1 ? "membro" : "membros"}
                        </span>
                      )}
                      {canSeeMembers && <span>•</span>}
                      <span>
                        Criado por{" "}
                        {club.creatorId ? (
                          <Link
                            to={`/usuario/${club.creatorId}`}
                            className="author-profile-link"
                          >
                            {club.creatorName || "Criador"}
                          </Link>
                        ) : (
                          club.creatorName || "Criador"
                        )}
                      </span>
                      <span>•</span>
                      <span>Criado em {formatDate(club.createdAt)}</span>
                    </div>
                  )}
                </div>
              </div>
            </div>

            <div className="editorial-header-actions">
              {isAdmin && (
                <Link
                  to={`/clube/${clubId}/gerenciar`}
                  className="editorial-btn-secondary"
                  title="Gerenciar clube"
                  aria-label="Gerenciar clube"
                >
                  ⚙ Gerenciar
                </Link>
              )}

              {club.format === "cycles" &&
                isAdmin &&
                !isArchived &&
                !showCreateCycleForm && (
                  <button
                    type="button"
                    className="editorial-btn-secondary"
                    onClick={() => {
                      setEditingCycleId(null);
                      setShowCreateCycleForm(true);
                    }}
                  >
                    + Novo ciclo
                  </button>
                )}

              {isMember && !isArchived && (
                <Link
                  to={
                    selectedAreaType === "cycle"
                      ? `/clube/${clubId}/nova-publicacao?area=cycle&cycleId=${selectedCycleId}`
                      : `/clube/${clubId}/nova-publicacao?area=general`
                  }
                  className="editorial-btn-primary"
                >
                  + Nova publicação
                </Link>
              )}

              {!isCreator && (
                <>
                  {isMember ? (
                    <button
                      type="button"
                      className="editorial-btn-ghost"
                      onClick={handleLeave}
                      disabled={actionLoading}
                    >
                      {actionLoading ? "Aguarde..." : "Sair do clube"}
                    </button>
                  ) : isArchived ? null : club.visibility === "public" ? (
                    <button
                      type="button"
                      className="editorial-btn-primary"
                      onClick={handleJoin}
                      disabled={actionLoading}
                    >
                      {actionLoading ? "Entrando..." : "Entrar no clube"}
                    </button>
                  ) : (
                    <button
                      type="button"
                      className="editorial-btn-primary"
                      onClick={handleJoin}
                      disabled={actionLoading || hasPendingRequest}
                    >
                      {actionLoading
                        ? "Enviando..."
                        : hasPendingRequest
                        ? "Solicitação enviada ✓"
                        : "Solicitar entrada"}
                    </button>
                  )}
                </>
              )}

              {isCreator && club.visibility === "private" && (
                <Link
                  to={`/clube/${clubId}/solicitacoes`}
                  className="editorial-btn-secondary"
                >
                  Solicitações de entrada
                </Link>
              )}
            </div>
          </div>
        </section>

        {!isMember && club.visibility === "public" && !isArchived && (
          <p className="post-login-message">
            Entre no clube para criar publicações e comentar.
          </p>
        )}

        {/* Visão restrita para não-membros (logados ou não) de clube privado */}
        {isPrivateNonMember ? (
          <section className="editorial-side-card" style={{ marginTop: 20 }}>
            <h2>Clube privado</h2>
            <p className="editorial-side-description">
              Apenas membros do clube podem visualizar as postagens.
            </p>
            {!isArchived && (
              <div style={{ marginTop: 14 }}>
                <button
                  type="button"
                  className="editorial-btn-primary"
                  onClick={handleJoin}
                  disabled={actionLoading || hasPendingRequest}
                >
                  {actionLoading
                    ? "Enviando..."
                    : hasPendingRequest
                    ? "Solicitação pendente ✓"
                    : "Solicitar entrada"}
                </button>
              </div>
            )}
          </section>
        ) : (
          <>
            {club.format === "cycles" && (
              <nav
                aria-label="Navegação de áreas e ciclos do clube"
                className="editorial-cycle-nav"
                ref={dropdownsContainerRef}
              >
                <div className="editorial-nav-primary">
                  <button
                    type="button"
                    className={
                      selectedAreaType === "general"
                        ? "editorial-nav-tab is-active"
                        : "editorial-nav-tab"
                    }
                    onClick={() => handleSelectArea("general")}
                  >
                    <span>Geral</span>
                  </button>

                  {activeCycle && (
                    <button
                      type="button"
                      className={
                        selectedAreaType === "cycle" &&
                        selectedCycleId === activeCycle.id
                          ? "editorial-nav-tab is-active"
                          : "editorial-nav-tab is-returnable"
                      }
                      onClick={() => handleSelectArea("cycle", activeCycle.id)}
                      title="Ver publicações do ciclo atual"
                    >
                      <span className="editorial-active-dot" />
                      <span className="editorial-nav-tab-label">
                        {activeCycle.title}
                      </span>
                      <span className="editorial-nav-tab-dates">
                        · {formatDate(activeCycle.startAt)} a{" "}
                        {formatDate(activeCycle.endAt)}
                      </span>
                    </button>
                  )}
                </div>

                <div className="editorial-nav-dropdowns">
                  <div className="editorial-dropdown">
                    <button
                      type="button"
                      className={
                        selectedPastCycle
                          ? "editorial-dropdown-trigger is-selected-past"
                          : "editorial-dropdown-trigger"
                      }
                      onClick={() =>
                        setOpenDropdown((prev) =>
                          prev === "past" ? null : "past"
                        )
                      }
                    >
                      <span>
                        {selectedPastCycle
                          ? `Anterior: ${selectedPastCycle.title}`
                          : `Ciclos anteriores (${pastCycles.length})`}
                      </span>
                      <span
                        className={
                          openDropdown === "past"
                            ? "editorial-chevron is-open"
                            : "editorial-chevron"
                        }
                      >
                        ▾
                      </span>
                    </button>

                    {openDropdown === "past" && (
                      <div className="editorial-dropdown-menu">
                        <div className="editorial-dropdown-head">
                          <span>Ciclos encerrados</span>
                          <span>Abertos p/ discussão</span>
                        </div>

                        {pastCycles.length === 0 ? (
                          <p className="editorial-dropdown-empty">
                            Ainda não há ciclos encerrados.
                          </p>
                        ) : (
                          <div className="editorial-dropdown-list">
                            {pastCycles.map((cycle) => (
                              <button
                                type="button"
                                key={cycle.id}
                                className={
                                  selectedCycleId === cycle.id
                                    ? "editorial-dropdown-item is-current"
                                    : "editorial-dropdown-item"
                                }
                                onClick={() =>
                                  handleSelectArea("cycle", cycle.id)
                                }
                              >
                                <div className="editorial-dropdown-item-main">
                                  {getCycleCoverSrc(cycle) &&
                                    !brokenCoverIds[cycle.id] && (
                                      <img
                                        src={getCycleCoverSrc(cycle)}
                                        alt=""
                                        className="editorial-dropdown-thumb"
                                        referrerPolicy="no-referrer"
                                        onError={() =>
                                          markCoverAsBroken(cycle.id)
                                        }
                                      />
                                    )}
                                  <div>
                                    <strong>{cycle.title}</strong>
                                    <small>
                                      {formatDate(cycle.startAt)} a{" "}
                                      {formatDate(cycle.endAt)}
                                    </small>
                                  </div>
                                </div>
                                <span className="editorial-item-pill">
                                  Encerrado
                                </span>
                              </button>
                            ))}
                          </div>
                        )}
                      </div>
                    )}
                  </div>

                  <div className="editorial-dropdown">
                    <button
                      type="button"
                      className={
                        selectedUpcomingCycle
                          ? "editorial-dropdown-trigger is-selected-upcoming"
                          : "editorial-dropdown-trigger"
                      }
                      onClick={() =>
                        setOpenDropdown((prev) =>
                          prev === "upcoming" ? null : "upcoming"
                        )
                      }
                    >
                      <span>
                        {selectedUpcomingCycle
                          ? `Próximo: ${selectedUpcomingCycle.title}`
                          : `Próximos ciclos (${upcomingCycles.length})`}
                      </span>
                      <span
                        className={
                          openDropdown === "upcoming"
                            ? "editorial-chevron is-open"
                            : "editorial-chevron"
                        }
                      >
                        ▾
                      </span>
                    </button>

                    {openDropdown === "upcoming" && (
                      <div className="editorial-dropdown-menu">
                        <div className="editorial-dropdown-head">
                          <span>Ciclos agendados</span>
                        </div>

                        {upcomingCycles.length === 0 ? (
                          <p className="editorial-dropdown-empty">
                            Nenhum próximo ciclo agendado.
                          </p>
                        ) : (
                          <div className="editorial-dropdown-list">
                            {upcomingCycles.map((cycle) => (
                              <button
                                type="button"
                                key={cycle.id}
                                className={
                                  selectedCycleId === cycle.id
                                    ? "editorial-dropdown-item is-current"
                                    : "editorial-dropdown-item"
                                }
                                onClick={() =>
                                  handleSelectArea("cycle", cycle.id)
                                }
                              >
                                <div className="editorial-dropdown-item-main">
                                  {getCycleCoverSrc(cycle) &&
                                    !brokenCoverIds[cycle.id] && (
                                      <img
                                        src={getCycleCoverSrc(cycle)}
                                        alt=""
                                        className="editorial-dropdown-thumb"
                                        referrerPolicy="no-referrer"
                                        onError={() =>
                                          markCoverAsBroken(cycle.id)
                                        }
                                      />
                                    )}
                                  <div>
                                    <strong>{cycle.title}</strong>
                                    <small>
                                      {formatDate(cycle.startAt)} a{" "}
                                      {formatDate(cycle.endAt)}
                                    </small>
                                  </div>
                                </div>
                                <span className="editorial-item-pill upcoming">
                                  Agendado
                                </span>
                              </button>
                            ))}
                          </div>
                        )}
                      </div>
                    )}
                  </div>
                </div>
              </nav>
            )}

            {club.format === "cycles" &&
              isAdmin &&
              !isArchived &&
              showCreateCycleForm && (
                <section className="cycle-management">
                  <form
                    className="cycle-create-form"
                    onSubmit={handleCreateCycle}
                  >
                    <h3>Criar novo ciclo</h3>

                    <label htmlFor="cycle-title">Nome do ciclo</label>
                    <input
                      id="cycle-title"
                      type="text"
                      value={cycleTitle}
                      onChange={(event) => setCycleTitle(event.target.value)}
                      placeholder="Ex.: Dezembro 2026 - Harry Potter"
                      required
                    />

                    <label htmlFor="cycle-description">Descrição</label>
                    <textarea
                      id="cycle-description"
                      value={cycleDescription}
                      onChange={(event) =>
                        setCycleDescription(event.target.value)
                      }
                      placeholder="Sobre o que será este ciclo?"
                      rows="3"
                    />

                    <label htmlFor="cycle-cover-url">
                      Link da imagem de capa (opcional)
                    </label>
                    <input
                      id="cycle-cover-url"
                      type="url"
                      value={cycleCoverImageUrl}
                      onChange={(event) =>
                        setCycleCoverImageUrl(event.target.value)
                      }
                      placeholder="https://exemplo.com/capa.jpg"
                    />

                    {isValidHttpUrl(cycleCoverImageUrl) && (
                      <div className="cycle-cover-preview">
                        <img
                          src={cycleCoverImageUrl.trim()}
                          alt="Prévia da capa do ciclo"
                          referrerPolicy="no-referrer"
                          onError={(event) => {
                            event.currentTarget.style.display = "none";
                          }}
                        />
                      </div>
                    )}

                    <div className="cycle-dates-grid">
                      <div>
                        <label htmlFor="cycle-start">Data de início</label>
                        <input
                          id="cycle-start"
                          type="date"
                          value={cycleStartAt}
                          onChange={(event) =>
                            setCycleStartAt(event.target.value)
                          }
                          required
                        />
                      </div>

                      <div>
                        <label htmlFor="cycle-end">Data de encerramento</label>
                        <input
                          id="cycle-end"
                          type="date"
                          value={cycleEndAt}
                          onChange={(event) =>
                            setCycleEndAt(event.target.value)
                          }
                          required
                        />
                      </div>
                    </div>

                    <div className="cycle-form-actions">
                      <button type="submit" disabled={actionLoading}>
                        {actionLoading ? "Criando..." : "Criar ciclo"}
                      </button>

                      <button
                        type="button"
                        className="cycle-cancel-button"
                        onClick={() => setShowCreateCycleForm(false)}
                        disabled={actionLoading}
                      >
                        Cancelar
                      </button>
                    </div>
                  </form>
                </section>
              )}

            {club.format === "cycles" &&
              selectedAreaType === "cycle" &&
              selectedCycle && (
                <section className="cycle-info-banner">
                  {editingCycleId === selectedCycle.id ? (
                    <form
                      className="cycle-create-form"
                      onSubmit={handleUpdateCycle}
                    >
                      <h3>Editar ciclo</h3>

                      <label htmlFor="edit-cycle-title">Nome do ciclo</label>
                      <input
                        id="edit-cycle-title"
                        type="text"
                        value={editCycleTitle}
                        onChange={(event) =>
                          setEditCycleTitle(event.target.value)
                        }
                        required
                      />

                      <label htmlFor="edit-cycle-description">Descrição</label>
                      <textarea
                        id="edit-cycle-description"
                        value={editCycleDescription}
                        onChange={(event) =>
                          setEditCycleDescription(event.target.value)
                        }
                        rows="3"
                      />

                      <label htmlFor="edit-cycle-cover-url">
                        Link da imagem de capa (opcional)
                      </label>
                      <input
                        id="edit-cycle-cover-url"
                        type="url"
                        value={editCycleCoverImageUrl}
                        onChange={(event) =>
                          setEditCycleCoverImageUrl(event.target.value)
                        }
                        placeholder="https://exemplo.com/capa.jpg"
                      />

                      {isValidHttpUrl(editCycleCoverImageUrl) && (
                        <div className="cycle-cover-preview">
                          <img
                            src={editCycleCoverImageUrl.trim()}
                            alt="Prévia da capa do ciclo"
                            referrerPolicy="no-referrer"
                            onError={(event) => {
                              event.currentTarget.style.display = "none";
                            }}
                          />
                        </div>
                      )}

                      <div className="cycle-dates-grid">
                        <div>
                          <label htmlFor="edit-cycle-start">
                            Data de início
                          </label>
                          <input
                            id="edit-cycle-start"
                            type="date"
                            value={editCycleStartAt}
                            onChange={(event) =>
                              setEditCycleStartAt(event.target.value)
                            }
                            required
                          />
                        </div>

                        <div>
                          <label htmlFor="edit-cycle-end">
                            Data de encerramento
                          </label>
                          <input
                            id="edit-cycle-end"
                            type="date"
                            value={editCycleEndAt}
                            onChange={(event) =>
                              setEditCycleEndAt(event.target.value)
                            }
                            required
                          />
                        </div>
                      </div>

                      <div className="cycle-form-actions">
                        <button type="submit" disabled={actionLoading}>
                          {actionLoading ? "Salvando..." : "Salvar alterações"}
                        </button>

                        <button
                          type="button"
                          className="cycle-cancel-button"
                          onClick={() => setEditingCycleId(null)}
                          disabled={actionLoading}
                        >
                          Cancelar
                        </button>
                      </div>
                    </form>
                  ) : (
                    <div className="cycle-info-layout">
                      {hasSelectedCycleCover ? (
                        <img
                          src={selectedCycleCoverSrc}
                          alt={`Capa de ${selectedCycle.title}`}
                          className="cycle-info-cover"
                          referrerPolicy="no-referrer"
                          onError={() => markCoverAsBroken(selectedCycle.id)}
                        />
                      ) : selectedCycleCoverSrc ? (
                        <div
                          className="cycle-info-cover cycle-info-cover-fallback"
                          title="Não foi possível carregar a imagem deste link"
                        >
                          <span>Capa indisponível</span>
                        </div>
                      ) : null}

                      <div className="cycle-info-body">
                        <div className="cycle-info-header">
                          <div className="cycle-info-meta">
                            <span
                              className={`cycle-badge status-${selectedCycle.status}`}
                            >
                              <span className="cycle-status-dot" />
                              {formatCycleStatus(selectedCycle.status)}
                            </span>
                            <span className="cycle-period">
                              {formatDate(selectedCycle.startAt)} a{" "}
                              {formatDate(selectedCycle.endAt)}
                            </span>
                          </div>

                          {isAdmin && !isArchived && (
                            <div className="cycle-admin-actions">
                              <button
                                type="button"
                                className="cycle-edit-button"
                                onClick={() =>
                                  handleStartEditCycle(selectedCycle)
                                }
                                disabled={actionLoading}
                              >
                                Editar ciclo
                              </button>

                              <button
                                type="button"
                                className="cycle-delete-button"
                                onClick={() => handleDeleteCycle(selectedCycle)}
                                disabled={actionLoading}
                              >
                                Excluir ciclo
                              </button>
                            </div>
                          )}
                        </div>

                        <h3>{selectedCycle.title}</h3>

                        {selectedCycle.description && (
                          <p className="cycle-info-description">
                            {selectedCycle.description}
                          </p>
                        )}

                        <div className="cycle-info-footer">
                          <span className="cycle-finished-note">
                            Ciclos encerrados continuam abertos para novas
                            publicações e discussões.
                          </span>
                          <span className="cycle-post-count">
                            {posts.length}{" "}
                            {posts.length === 1
                              ? "publicação neste ciclo"
                              : "publicações neste ciclo"}
                          </span>
                        </div>
                      </div>
                    </div>
                  )}
                </section>
              )}

            <div className="mobile-club-context-bar">
              {cycleTimeline && cycleTimeline.mode === "active" && (
                <div className="mobile-cycle-pill">
                  <span className="editorial-active-dot" />
                  <span>
                    {cycleTimeline.elapsedDays !== null
                      ? `Dia ${cycleTimeline.elapsedDays}/${cycleTimeline.totalDays}`
                      : "Ciclo ativo"}
                    {cycleTimeline.remainingDays !== null
                      ? ` · ${cycleTimeline.remainingDays}d restantes`
                      : ""}
                  </span>
                </div>
              )}

              {cycleTimeline && cycleTimeline.mode === "upcoming" && (
                <div className="mobile-cycle-pill is-upcoming">
                  <span>
                    Próximo ciclo em {cycleTimeline.daysUntilStart}{" "}
                    {cycleTimeline.daysUntilStart === 1 ? "dia" : "dias"}
                  </span>
                </div>
              )}

              <div className="mobile-context-actions">
                <button
                  type="button"
                  className="mobile-context-btn"
                  onClick={() => setAboutModalOpen(true)}
                >
                  Sobre o clube
                </button>

                {canSeeMembers && (
                  <button
                    type="button"
                    className="mobile-context-btn"
                    onClick={() => setMembersModalOpen(true)}
                  >
                    Membros ({members.length})
                  </button>
                )}
              </div>
            </div>

            <div className="editorial-workspace-grid">
              <section className="club-posts-section">
                <div className="club-posts-heading">
                  <div className="feed-title-group">
                    <h2>
                      {globalClubQuery
                        ? `Resultados no clube inteiro`
                        : club.format === "cycles"
                        ? selectedAreaType === "general"
                          ? "Assuntos gerais"
                          : "Publicações do ciclo"
                        : "Publicações"}
                    </h2>
                    <span className="feed-count-pill">
                      {displayedPosts.length}
                    </span>
                  </div>

                  {posts.length > 1 && (
                    <button
                      type="button"
                      className="feed-sort-button"
                      onClick={() => setSortAscending((prev) => !prev)}
                    >
                      Ordenar:{" "}
                      <strong>
                        {sortAscending ? "Mais antigas" : "Mais recentes"}
                      </strong>
                    </button>
                  )}
                </div>

                {globalClubQuery && (
                  <div className="feed-global-banner">
                    <span>
                      Buscando em todo o clube por{" "}
                      <strong>&ldquo;{globalClubQuery}&rdquo;</strong>
                    </span>
                    <button type="button" onClick={handleClearGlobalSearch}>
                      Voltar para {currentAreaLabel}
                    </button>
                  </div>
                )}

                <div className="feed-toolbar">
                  <div className="feed-search-box">
                    <input
                      type="text"
                      value={tabSearch}
                      onChange={(e) => setTabSearch(e.target.value)}
                      placeholder={`Filtrar em "${currentAreaLabel}" (título, autor, #tag)...`}
                    />
                    {tabSearch && (
                      <button
                        type="button"
                        className="feed-search-clear"
                        onClick={() => setTabSearch("")}
                      >
                        ×
                      </button>
                    )}
                  </div>

                  <div className="feed-filter-pills">
                    {[
                      { key: "all", label: "Todas" },
                      { key: "no-spoiler", label: "Sem spoiler" },
                      { key: "spoiler", label: "Com spoiler" },
                      { key: "pinned", label: "Fixadas" },
                      ...(user ? [{ key: "mine", label: "Minhas" }] : [])
                    ].map((pill) => (
                      <button
                        key={pill.key}
                        type="button"
                        className={`feed-filter-pill ${
                          postFilter === pill.key ? "is-active" : ""
                        }`}
                        onClick={() => setPostFilter(pill.key)}
                      >
                        {pill.label}
                      </button>
                    ))}
                  </div>
                </div>

                {displayedPosts.length === 0 ? (
                  <p className="posts-empty">
                    {globalClubQuery || tabSearch || postFilter !== "all"
                      ? "Nenhuma publicação corresponde aos filtros atuais."
                      : "Ainda não há publicações nesta área."}
                  </p>
                ) : (
                  <div className="club-posts-list">
                    {displayedPosts.map((post) => {
                      const isPostAuthor = user?.uid === post.authorId;

                      const canDelete = Boolean(
                        user && (isPostAuthor || isAdmin)
                      );

                      const canReport = Boolean(
                        user && isMember && (isAdmin || !isPostAuthor)
                      );

                      const hasPostSpoiler = Boolean(post.hasSpoiler);

                      const areaOriginLabel =
                        post.areaType === "cycle"
                          ? cycleTitleById.get(post.cycleId) || "Ciclo"
                          : "# Geral";

                      const commentsCount = Number(post.commentsCount) || 0;

                      return (
                        <article className="club-post-card" key={post.id}>
                          <div className="post-card-top">
                            <div className="post-header">
                              <div className="post-avatar">
                                {post.authorPhotoURL ? (
                                  <img
                                    src={post.authorPhotoURL}
                                    alt={post.authorName || "Usuário"}
                                    style={{
                                      width: "100%",
                                      height: "100%",
                                      objectFit: "cover",
                                      borderRadius: "50%"
                                    }}
                                  />
                                ) : (
                                  getInitials(post.authorName)
                                )}
                              </div>
                              <div>
                                <div className="post-author-row">
                                  {post.authorId ? (
                                    <Link
                                      to={`/usuario/${post.authorId}`}
                                      className="author-profile-link"
                                    >
                                      <strong>
                                        {post.authorName || "Usuário"}
                                      </strong>
                                    </Link>
                                  ) : (
                                    <strong>
                                      {post.authorName || "Usuário"}
                                    </strong>
                                  )}
                                </div>
                                <small>{formatDateTime(post.createdAt)}</small>
                              </div>
                            </div>

                            <div className="post-header-right">
                              <div className="post-status-labels">
                                {globalClubQuery && club.format === "cycles" && (
                                  <span className="post-area-badge">
                                    {areaOriginLabel}
                                  </span>
                                )}

                                {post.isPinned && (
                                  <span className="post-pinned-label">
                                    Fixada
                                  </span>
                                )}

                                {post.isFeatured && (
                                  <span className="post-featured-label">
                                    Destacada
                                  </span>
                                )}

                                {hasPostSpoiler && (
                                  <span className="post-spoiler-badge">
                                    Spoiler:{" "}
                                    {post.spoilerDescription || "Marcado"}
                                  </span>
                                )}
                              </div>

                              {user && (
                                <PostOptionsMenu
                                  post={post}
                                  user={user}
                                  clubName={club.name}
                                  clubVisibility={club.visibility}
                                  members={members}
                                  canDelete={canDelete}
                                  canReport={canReport}
                                  canShare={true}
                                  canPin={isAdmin}
                                  onDelete={() => handleDeletePost(post)}
                                  onTogglePin={() => handleTogglePin(post)}
                                  onToggleFeature={() => handleToggleFeature(post)}
                                />
                              )}
                            </div>
                          </div>

                          <Link
                            to={`/clube/${clubId}/post/${post.id}`}
                            className="club-post-card-link"
                          >
                            <div className="post-card-info">
                              <span>{post.category || "Publicação"}</span>
                            </div>

                            <h3>{post.title || "Sem título"}</h3>

                            <div className="post-content">
                              <div
                                className={
                                  hasPostSpoiler
                                    ? "ec-spoiler-blur-wrap"
                                    : undefined
                                }
                              >
                                <FormattedContent
                                  content={post.content || ""}
                                  preview={true}
                                  blurred={hasPostSpoiler}
                                />
                              </div>
                            </div>

                            {post.tags?.length > 0 && (
                              <div className="post-card-tags">
                                {post.tags.map((tag) => (
                                  <span key={tag}>#{tag}</span>
                                ))}
                              </div>
                            )}
                          </Link>

                          {post.poll && (
                            <PollBlock
                              postId={post.id}
                              poll={post.poll}
                              currentUserId={user?.uid}
                              authorId={post.authorId}
                              isMember={isMember}
                              onPollUpdated={handlePollUpdated}
                            />
                          )}

                          <div
                            style={{
                              display: "flex",
                              alignItems: "center",
                              justifyContent: "space-between",
                              gap: "12px",
                              marginTop: "10px"
                            }}
                          >
                            <LikeButton
                              postId={post.id}
                              clubId={clubId}
                              user={user}
                              initialLiked={likedPostIds.has(post.id)}
                              initialCount={post.likesCount || 0}
                              onChange={({ liked, likesCount }) => {
                                setLikedPostIds((prev) => {
                                  const next = new Set(prev);
                                  if (liked) next.add(post.id);
                                  else next.delete(post.id);
                                  return next;
                                });
                                setPosts((prev) =>
                                  prev.map((item) =>
                                    item.id === post.id
                                      ? { ...item, likesCount }
                                      : item
                                  )
                                );
                              }}
                            />

                            <Link
                              to={`/clube/${clubId}/post/${post.id}`}
                              className="post-comment-count"
                            >
                              💬 {commentsCount}{" "}
                              {commentsCount === 1
                                ? "comentário"
                                : "comentários"}
                            </Link>
                          </div>
                        </article>
                      );
                    })}
                  </div>
                )}
              </section>

              <aside className="editorial-sidebar">
                {cycleTimeline && (
                  <div className="editorial-side-card">
                    <h3>Andamento do ciclo</h3>

                    {cycleTimeline.mode === "active" && (
                      <div className="cycle-progress-box">
                        <div className="cycle-progress-top">
                          <strong>
                            {cycleTimeline.elapsedDays !== null
                              ? `Dia ${cycleTimeline.elapsedDays} de ${cycleTimeline.totalDays}`
                              : "Ciclo em andamento"}
                          </strong>
                          <span>{cycleTimeline.progressPercent}%</span>
                        </div>

                        <div className="cycle-progress-track">
                          <div
                            className="cycle-progress-fill"
                            style={{
                              width: `${cycleTimeline.progressPercent}%`
                            }}
                          />
                        </div>

                        <p className="cycle-progress-title">
                          {cycleTimeline.cycle.title}
                        </p>

                        {cycleTimeline.remainingDays !== null && (
                          <p className="cycle-countdown-badge">
                            {cycleTimeline.remainingDays === 0
                              ? "Encerra hoje!"
                              : `Faltam ${cycleTimeline.remainingDays} ${
                                  cycleTimeline.remainingDays === 1
                                    ? "dia"
                                    : "dias"
                                } para encerrar · ${formatDate(
                                  cycleTimeline.cycle.endAt
                                )}`}
                          </p>
                        )}
                      </div>
                    )}

                    {cycleTimeline.mode === "upcoming" && (
                      <div className="cycle-upcoming-box">
                        <span className="cycle-upcoming-kicker">
                          Contagem regressiva
                        </span>
                        <p className="cycle-progress-title">
                          {cycleTimeline.daysUntilStart === 0
                            ? `Começa hoje — ${cycleTimeline.cycle.title}`
                            : `Próximo ciclo começa em ${
                                cycleTimeline.daysUntilStart
                              } ${
                                cycleTimeline.daysUntilStart === 1
                                  ? "dia"
                                  : "dias"
                              } — ${cycleTimeline.cycle.title}`}
                        </p>
                        <small className="cycle-upcoming-date">
                          Início em {formatDate(cycleTimeline.cycle.startAt)}
                        </small>
                      </div>
                    )}

                    {cycleTimeline.mode === "empty" && (
                      <div className="cycle-empty-box">
                        <p className="editorial-side-empty">
                          Nenhum ciclo ativo ou agendado no momento.
                        </p>
                        {isAdmin && !isArchived && (
                          <button
                            type="button"
                            className="editorial-btn-secondary cycle-side-cta"
                            onClick={() => setShowCreateCycleForm(true)}
                          >
                            + Agendar próximo ciclo
                          </button>
                        )}
                      </div>
                    )}
                  </div>
                )}

                <div className="editorial-side-card">
                  <h3>Sobre o clube</h3>
                  <p className="editorial-side-description">
                    {club.description}
                  </p>

                  <dl className="editorial-side-facts">
                    <div>
                      <dt>Formato</dt>
                      <dd>
                        {club.format === "forum" ? "Fórum" : "Por ciclos"}
                      </dd>
                    </div>
                    <div>
                      <dt>Visibilidade</dt>
                      <dd>
                        {club.visibility === "public" ? "Público" : "Privado"}
                      </dd>
                    </div>
                    {club.format === "cycles" && activeCycle && (
                      <div>
                        <dt>Ciclo atual</dt>
                        <dd>{activeCycle.title}</dd>
                      </div>
                    )}
                  </dl>
                </div>

                <div className="editorial-side-card">
                  <div className="editorial-side-head">
                    <h3>Membros relevantes · {members.length}</h3>
                    {members.length > relevantMembers.length && (
                      <button
                        type="button"
                        className="editorial-see-all-btn"
                        onClick={() => setMembersModalOpen(true)}
                      >
                        Ver todos
                      </button>
                    )}
                  </div>

                  {relevantMembers.length === 0 ? (
                    <p className="editorial-side-empty">
                      Nenhum membro encontrado.
                    </p>
                  ) : (
                    <ul className="editorial-member-list">
                      {relevantMembers.map((member) => (
                        <li key={member.id} className="editorial-member-item">
                          <div className="editorial-member-left">
                            <span className="editorial-member-avatar">
                              {member.photoURL ? (
                                <img
                                  src={member.photoURL}
                                  alt={member.name || "Membro"}
                                  style={{
                                    width: "100%",
                                    height: "100%",
                                    objectFit: "cover",
                                    borderRadius: "50%"
                                  }}
                                />
                              ) : (
                                getInitials(member.name)
                              )}
                            </span>
                            <div className="editorial-member-text">
                              {member.userId ? (
                                <Link
                                  to={`/usuario/${member.userId}`}
                                  className="author-profile-link"
                                >
                                  <strong>
                                    {member.name || "Perfil não encontrado"}
                                  </strong>
                                </Link>
                              ) : (
                                <strong>
                                  {member.name || "Perfil não encontrado"}
                                </strong>
                              )}
                              <small>Desde {formatDate(member.joinedAt)}</small>
                            </div>
                          </div>

                          <span
                            className={
                              member.role === "admin"
                                ? "editorial-role-badge is-admin"
                                : "editorial-role-badge"
                            }
                          >
                            {formatRole(member.role)}
                          </span>
                        </li>
                      ))}
                    </ul>
                  )}
                </div>
              </aside>
            </div>

            {membersModalOpen && (
              <div
                className="ec-modal-backdrop"
                onClick={() => setMembersModalOpen(false)}
              >
                <div
                  className="ec-modal-card"
                  onClick={(e) => e.stopPropagation()}
                >
                  <div className="ec-modal-header">
                    <h3>Membros ({members.length})</h3>
                    <button
                      type="button"
                      className="ec-modal-close"
                      onClick={() => setMembersModalOpen(false)}
                    >
                      ×
                    </button>
                  </div>
                  <ul className="editorial-member-list ec-modal-list">
                    {members.map((member) => (
                      <li key={member.id} className="editorial-member-item">
                        <div className="editorial-member-left">
                          <span className="editorial-member-avatar">
                            {member.photoURL ? (
                              <img
                                src={member.photoURL}
                                alt={member.name || "Membro"}
                                style={{
                                  width: "100%",
                                  height: "100%",
                                  objectFit: "cover",
                                  borderRadius: "50%"
                                }}
                              />
                            ) : (
                              getInitials(member.name)
                            )}
                          </span>
                          <div className="editorial-member-text">
                            {member.userId ? (
                              <Link
                                to={`/usuario/${member.userId}`}
                                className="author-profile-link"
                                onClick={() => setMembersModalOpen(false)}
                              >
                                <strong>
                                  {member.name || "Perfil não encontrado"}
                                </strong>
                              </Link>
                            ) : (
                              <strong>
                                {member.name || "Perfil não encontrado"}
                              </strong>
                            )}
                            <small>Desde {formatDate(member.joinedAt)}</small>
                          </div>
                        </div>
                        <span
                          className={
                            member.role === "admin"
                              ? "editorial-role-badge is-admin"
                              : "editorial-role-badge"
                          }
                        >
                          {formatRole(member.role)}
                        </span>
                      </li>
                    ))}
                  </ul>
                </div>
              </div>
            )}

            {aboutModalOpen && (
              <div
                className="ec-modal-backdrop"
                onClick={() => setAboutModalOpen(false)}
              >
                <div
                  className="ec-modal-card"
                  onClick={(e) => e.stopPropagation()}
                >
                  <div className="ec-modal-header">
                    <h3>Sobre o clube</h3>
                    <button
                      type="button"
                      className="ec-modal-close"
                      onClick={() => setAboutModalOpen(false)}
                    >
                      ×
                    </button>
                  </div>
                  <p className="editorial-side-description">
                    {club.description}
                  </p>
                  <dl className="editorial-side-facts">
                    <div>
                      <dt>Formato</dt>
                      <dd>
                        {club.format === "forum" ? "Fórum" : "Por ciclos"}
                      </dd>
                    </div>
                    <div>
                      <dt>Visibilidade</dt>
                      <dd>
                        {club.visibility === "public" ? "Público" : "Privado"}
                      </dd>
                    </div>
                    {club.format === "cycles" && activeCycle && (
                      <div>
                        <dt>Ciclo atual</dt>
                        <dd>{activeCycle.title}</dd>
                      </div>
                    )}
                  </dl>
                </div>
              </div>
            )}
          </>
        )}
      </div>

      {confirmModal && (
        <div
          className="ec-report-overlay"
          onClick={(event) => {
            if (event.target === event.currentTarget && !confirmLoading) {
              setConfirmModal(null);
            }
          }}
        >
          <section
            className="ec-report-modal"
            role="dialog"
            aria-modal="true"
            aria-labelledby="club-confirm-modal-title"
          >
            <div className="ec-report-head">
              <div>
                <span className="ec-report-eyebrow">
                  {confirmModal.eyebrow || "CONFIRMAÇÃO"}
                </span>
                <h2 id="club-confirm-modal-title">{confirmModal.title}</h2>
              </div>
              <button
                type="button"
                className="ec-report-close"
                aria-label="Fechar modal"
                onClick={() => setConfirmModal(null)}
                disabled={confirmLoading}
              >
                ×
              </button>
            </div>

            <p className="ec-report-subtitle" style={{ marginTop: "14px" }}>
              {confirmModal.description}
            </p>

            <div className="ec-report-actions" style={{ marginTop: "20px" }}>
              <button
                type="button"
                className="ec-report-btn-cancel"
                onClick={() => setConfirmModal(null)}
                disabled={confirmLoading}
              >
                Cancelar
              </button>

              <button
                type="button"
                className="ec-report-btn-submit"
                onClick={() => confirmModal.onConfirm?.()}
                disabled={confirmLoading}
              >
                {confirmLoading ? "Excluindo..." : confirmModal.confirmLabel}
              </button>
            </div>
          </section>
        </div>
      )}

      {cropSrc && (
        <ImageCropper
          imageSrc={cropSrc}
          aspect={1}
          output={AVATAR_OUTPUT}
          maxLength={MAX_AVATAR_LENGTH}
          cropShape="rect"
          title="Recortar foto do clube"
          onConfirm={handleCropConfirm}
          onCancel={() => setCropSrc(null)}
        />
      )}
    </main>
  );
}

export default ClubDetails;