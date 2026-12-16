
import {
  collection,
  addDoc,
  setDoc,
  getDocs,
  getDoc,
  doc,
  query,
  where,
  updateDoc,
  deleteDoc,
  serverTimestamp
} from "firebase/firestore";

import { db, auth } from "../firebase";
import { getPublicProfile } from "./userService";

function getProfileName(profile, fallback = "Usuário") {
  if (profile?.username) {
    return `@${profile.username.replace(/^@/, "")}`;
  }

  return profile?.name || fallback;
}

async function getUserPublicName(userId, fallback = "Usuário") {
  if (!userId) return fallback;

  try {
    const profile = await getPublicProfile(userId);
    return getProfileName(profile, fallback);
  } catch (error) {
    console.error("Erro ao buscar perfil público:", error);
    return fallback;
  }
}

// Todos os membros terão o ID: clubId_userId.
function getMembershipRef(clubId, userId) {
  return doc(db, "clubMembers", `${clubId}_${userId}`);
}

// Garante que o criador também esteja registrado como administrador.
async function ensureCreatorMembership(clubId, clubData) {
  const currentUser = auth.currentUser;

  if (!currentUser || currentUser.uid !== clubData.creatorId) {
    return false;
  }

  try {
    const membershipRef = getMembershipRef(clubId, currentUser.uid);
    const existing = await getDoc(membershipRef);

    if (existing.exists()) {
      return false;
    }

    const name = await getUserPublicName(
      currentUser.uid,
      currentUser.displayName || "Criador"
    );

    await setDoc(membershipRef, {
      clubId,
      userId: currentUser.uid,
      name,
      role: "admin",
      joinedAt: clubData.createdAt || serverTimestamp()
    });

    return true;
  } catch (error) {
    console.error("Não foi possível corrigir o registro do criador:", error);
    return false;
  }
}

// Criar clube e cadastrar o criador como administrador.
export async function createClub(clubData, user) {
  const creatorName = await getUserPublicName(
    user.uid,
    user.displayName || "Criador"
  );

  const clubRef = await addDoc(collection(db, "clubs"), {
    name: clubData.name,
    description: clubData.description,
    category: clubData.category,
    visibility: clubData.visibility,
    format: clubData.format,
    creatorId: user.uid,
    creatorName,
    photoURL: clubData.photoURL || null,
    status: "active",
    createdAt: serverTimestamp()
  });

  await setDoc(getMembershipRef(clubRef.id, user.uid), {
    clubId: clubRef.id,
    userId: user.uid,
    name: creatorName,
    role: "admin",
    joinedAt: serverTimestamp()
  });

  return clubRef.id;
}

// Trocar ou remover (null) a foto do clube. As regras exigem ser administrador.
export async function updateClubPhoto(clubId, photoURL) {
  await updateDoc(doc(db, "clubs", clubId), { photoURL });
}

// Buscar participação de um usuário pelo ID padronizado.
export async function getClubMembership(clubId, userId) {
  if (!userId) return null;

  const membershipRef = getMembershipRef(clubId, userId);
  const snapshot = await getDoc(membershipRef);

  if (!snapshot.exists()) return null;

  return {
    id: snapshot.id,
    ...snapshot.data()
  };
}

export async function hasJoinedClub(clubId, userId) {
  const membership = await getClubMembership(clubId, userId);
  return Boolean(membership);
}

// Buscar os membros de um clube.
// O Firestore também verifica se o usuário tem permissão.
export async function getClubMembers(clubId) {
  const membersQuery = query(
    collection(db, "clubMembers"),
    where("clubId", "==", clubId)
  );

  const snapshot = await getDocs(membersQuery);

  return Promise.all(
    snapshot.docs.map(async (document) => {
      const memberData = document.data();

      const name = await getUserPublicName(
        memberData.userId,
        memberData.name || "Usuário"
      );

      return {
        id: document.id,
        ...memberData,
        name
      };
    })
  );
}

// Buscar clubes.
// A quantidade de membros de um clube privado só é consultada
// quando o usuário é participante ou criador.
export async function getClubs(userId = null) {
  const clubsSnapshot = await getDocs(collection(db, "clubs"));

  return Promise.all(
    clubsSnapshot.docs.map(async (document) => {
      const clubData = document.data();
      const clubId = document.id;

      if (userId && clubData.creatorId === userId) {
        await ensureCreatorMembership(clubId, clubData);
      }

      const membership = userId
        ? await getClubMembership(clubId, userId)
        : null;

      const isMember = Boolean(membership) ||
        Boolean(userId && clubData.creatorId === userId);

      const canSeeMembers =
        clubData.visibility === "public" || isMember;

      let memberCount = null;

      if (canSeeMembers) {
        const membersQuery = query(
          collection(db, "clubMembers"),
          where("clubId", "==", clubId)
        );

        const membersSnapshot = await getDocs(membersQuery);
        memberCount = membersSnapshot.size;
      }

      const creatorName = await getUserPublicName(
        clubData.creatorId,
        clubData.creatorName || "Criador"
      );

      return {
        id: clubId,
        ...clubData,
        creatorName,
        memberCount,
        isMember,
        myRole: membership?.role ||
          (userId && clubData.creatorId === userId ? "admin" : null)
      };
    })
  );
}

// Buscar um clube específico.
export async function getClubById(clubId) {
  const clubRef = doc(db, "clubs", clubId);
  const clubSnapshot = await getDoc(clubRef);

  if (!clubSnapshot.exists()) return null;

  const clubData = clubSnapshot.data();

  await ensureCreatorMembership(clubId, clubData);

  const creatorName = await getUserPublicName(
    clubData.creatorId,
    clubData.creatorName || "Criador"
  );

  return {
    id: clubSnapshot.id,
    ...clubData,
    creatorName
  };
}

// Entrar diretamente em clube público.
export async function joinPublicClub(clubId, user) {
  const club = await getClubById(clubId);

  if (!club) {
    throw new Error("Clube não encontrado.");
  }

  if (club.visibility !== "public" || club.status !== "active") {
    throw new Error("Este clube não está disponível para entrada direta.");
  }

  if (club.creatorId === user.uid) {
    throw new Error("Você já é o criador deste clube.");
  }

  if (await hasJoinedClub(clubId, user.uid)) {
    throw new Error("Você já é membro deste clube.");
  }

  const name = await getUserPublicName(
    user.uid,
    user.displayName || "Usuário"
  );

  await setDoc(getMembershipRef(clubId, user.uid), {
    clubId,
    userId: user.uid,
    name,
    role: "member",
    joinedAt: serverTimestamp()
  });
}

// Sair de um clube.
export async function leaveClub(clubId, user) {
  const club = await getClubById(clubId);

  if (!club) {
    throw new Error("Clube não encontrado.");
  }

  if (club.creatorId === user.uid) {
    throw new Error("O criador não pode sair do clube por aqui.");
  }

  const membership = await getClubMembership(clubId, user.uid);

  if (!membership) {
    throw new Error("Você não é membro deste clube.");
  }

  await deleteDoc(getMembershipRef(clubId, user.uid));
}

// Solicitar entrada em clube privado.
export async function requestToJoinClub(clubId, user) {
  const club = await getClubById(clubId);

  if (!club) {
    throw new Error("Clube não encontrado.");
  }

  if (club.creatorId === user.uid) {
    throw new Error("Você já é o criador deste clube.");
  }

  if (club.visibility !== "private") {
    throw new Error("Este clube não precisa de solicitação de entrada.");
  }

  if (await hasJoinedClub(clubId, user.uid)) {
    throw new Error("Você já é membro deste clube.");
  }

  const existingQuery = query(
    collection(db, "joinRequests"),
    where("clubId", "==", clubId),
    where("userId", "==", user.uid),
    where("status", "==", "pending")
  );

  const existingRequests = await getDocs(existingQuery);

  if (!existingRequests.empty) {
    throw new Error("Você já possui uma solicitação pendente.");
  }

  const userName = await getUserPublicName(
    user.uid,
    user.displayName || "Usuário"
  );

  await addDoc(collection(db, "joinRequests"), {
    clubId,
    userId: user.uid,
    userName,
    status: "pending",
    createdAt: serverTimestamp()
  });
}

// Buscar solicitações pendentes de um clube.
export async function getClubJoinRequests(clubId) {
  const requestsQuery = query(
    collection(db, "joinRequests"),
    where("clubId", "==", clubId),
    where("status", "==", "pending")
  );

  const querySnapshot = await getDocs(requestsQuery);

  return Promise.all(
    querySnapshot.docs.map(async (document) => {
      const requestData = document.data();

      const userName = await getUserPublicName(
        requestData.userId,
        requestData.userName || "Usuário"
      );

      return {
        id: document.id,
        ...requestData,
        userName
      };
    })
  );
}

// Aprovar solicitação.
export async function approveJoinRequest(requestId) {
  const requestRef = doc(db, "joinRequests", requestId);
  const requestSnapshot = await getDoc(requestRef);

  if (!requestSnapshot.exists()) {
    throw new Error("Solicitação não encontrada.");
  }

  const requestData = requestSnapshot.data();

  if (requestData.status !== "pending") {
    throw new Error("Esta solicitação já foi respondida.");
  }

  if (!(await hasJoinedClub(requestData.clubId, requestData.userId))) {
    const name = await getUserPublicName(
      requestData.userId,
      requestData.userName || "Usuário"
    );

    await setDoc(
      getMembershipRef(requestData.clubId, requestData.userId),
      {
        clubId: requestData.clubId,
        userId: requestData.userId,
        name,
        role: "member",
        joinedAt: serverTimestamp()
      }
    );
  }

  await updateDoc(requestRef, {
    status: "approved"
  });
}

// Rejeitar solicitação.
export async function rejectJoinRequest(requestId) {
  const requestRef = doc(db, "joinRequests", requestId);
  const requestSnapshot = await getDoc(requestRef);

  if (!requestSnapshot.exists()) {
    throw new Error("Solicitação não encontrada.");
  }

  if (requestSnapshot.data().status !== "pending") {
    throw new Error("Esta solicitação já foi respondida.");
  }

  await updateDoc(requestRef, {
    status: "rejected"
  });
}

// Verificar se existe solicitação pendente.
export async function hasPendingJoinRequest(clubId, userId) {
  const pendingQuery = query(
    collection(db, "joinRequests"),
    where("clubId", "==", clubId),
    where("userId", "==", userId),
    where("status", "==", "pending")
  );

  const snapshot = await getDocs(pendingQuery);

  return !snapshot.empty;
}

// Buscar os clubes dos quais um usuário participa.
// Também inclui clubes criados por ele que ainda não tenham o registro de membro.
export async function getUserClubs(userId) {
  if (!userId) return [];

  const membershipsQuery = query(
    collection(db, "clubMembers"),
    where("userId", "==", userId)
  );

  const createdQuery = query(
    collection(db, "clubs"),
    where("creatorId", "==", userId)
  );

  const [membershipsSnapshot, createdSnapshot] = await Promise.all([
    getDocs(membershipsQuery),
    getDocs(createdQuery)
  ]);

  const roles = new Map();
  const clubs = new Map();

  membershipsSnapshot.docs.forEach((document) => {
    const membership = document.data();
    roles.set(membership.clubId, membership.role);
  });

  createdSnapshot.docs.forEach((document) => {
    clubs.set(document.id, { id: document.id, ...document.data() });
    roles.set(document.id, "admin");
  });

  const missingClubIds = [...roles.keys()].filter(
    (clubId) => !clubs.has(clubId)
  );

  const loadedClubs = await Promise.all(
    missingClubIds.map(async (clubId) => {
      try {
        const snapshot = await getDoc(doc(db, "clubs", clubId));

        if (!snapshot.exists()) return null;

        return { id: snapshot.id, ...snapshot.data() };
      } catch (error) {
        console.error("Não foi possível carregar o clube:", clubId, error);
        return null;
      }
    })
  );

  loadedClubs.filter(Boolean).forEach((club) => clubs.set(club.id, club));

  return [...clubs.values()]
    .map((club) => ({ ...club, myRole: roles.get(club.id) || "member" }))
    .sort((a, b) => (a.name || "").localeCompare(b.name || "", "pt-BR"));
}
