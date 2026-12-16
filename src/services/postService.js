
import {
  collection,
  addDoc,
  getDocs,
  getDoc,
  doc,
  query,
  where,
  updateDoc,
  deleteDoc,
  serverTimestamp
} from "firebase/firestore";

import { db } from "../firebase";
import { getPublicProfile, getPublicDisplayName } from "./userService";
import { deletePostImage } from "./postImageService";

// ----------------------------------------
// UTILITÁRIOS
// ----------------------------------------

async function getAuthorName(user) {
  try {
    const profile = await getPublicProfile(user.uid);

    if (profile?.username) {
      return `@${profile.username.replace(/^@/, "")}`;
    }

    return profile?.name || user.displayName || "Usuário";
  } catch (error) {
    console.error("Erro ao buscar nome do autor:", error);
    return user.displayName || "Usuário";
  }
}

function sortPosts(posts) {
  return posts.sort((a, b) => {
    if (a.isPinned !== b.isPinned) {
      return a.isPinned ? -1 : 1;
    }

    const dateA = a.createdAt?.toMillis?.() || 0;
    const dateB = b.createdAt?.toMillis?.() || 0;

    return dateB - dateA;
  });
}

function sortByDate(items) {
  return items.sort((a, b) => {
    const dateA = a.createdAt?.toMillis?.() || 0;
    const dateB = b.createdAt?.toMillis?.() || 0;

    return dateA - dateB;
  });
}

// Substitui o nome salvo no registro pelo nome público atual do autor.
// Se o perfil não puder ser lido, mantém o nome salvo.
async function withCurrentAuthorNames(items, idField, nameField) {
  const ids = [...new Set(items.map((item) => item[idField]).filter(Boolean))];

  const names = new Map(
    await Promise.all(
      ids.map(async (id) => [id, await getPublicDisplayName(id, null)])
    )
  );

  return items.map((item) => ({
    ...item,
    [nameField]: names.get(item[idField]) || item[nameField]
  }));
}

// ----------------------------------------
// PUBLICAÇÕES
// ----------------------------------------

export async function getClubPosts(clubId) {
  const postsQuery = query(
    collection(db, "posts"),
    where("clubId", "==", clubId)
  );

  const snapshot = await getDocs(postsQuery);

  const posts = snapshot.docs.map((document) => ({
    id: document.id,
    ...document.data()
  }));

  const postsWithNames = await withCurrentAuthorNames(
    posts,
    "authorId",
    "authorName"
  );

  return sortPosts(postsWithNames);
}

export async function getClubPost(postId) {
  const snapshot = await getDoc(doc(db, "posts", postId));

  if (!snapshot.exists()) {
    return null;
  }

  const post = {
    id: snapshot.id,
    ...snapshot.data()
  };

  const [postWithName] = await withCurrentAuthorNames(
    [post],
    "authorId",
    "authorName"
  );

  return postWithName;
}

export async function createClubPost(clubId, user, postData) {
  const title = postData.title.trim();
  const content = postData.content.trim();
  const category = postData.category;
  const tags = [...new Set(
    (postData.tags || [])
      .map((tag) => tag.trim())
      .filter(Boolean)
  )].slice(0, 20);

  if (!title) {
    throw new Error("A publicação precisa de um título.");
  }

  if (!content) {
    throw new Error("A publicação não pode estar vazia.");
  }

  if (!category) {
    throw new Error("Selecione uma categoria.");
  }

  const authorName = await getAuthorName(user);

  const postRef = await addDoc(collection(db, "posts"), {
    clubId,
    areaType: "general",
    cycleId: null,
    areaId: `${clubId}_general`,
    authorId: user.uid,
    authorName,
    title,
    content,
    category,
    tags,
    isPinned: false,
    isFeatured: false,
    createdAt: serverTimestamp()
  });

  return postRef.id;
}

export async function deleteClubPost(postId, clubId) {
  const commentsQuery = query(
    collection(db, "comments"),
    where("postId", "==", postId),
    where("clubId", "==", clubId)
  );

  const commentsSnapshot = await getDocs(commentsQuery);

  for (const comment of commentsSnapshot.docs) {
    await deleteDoc(doc(db, "comments", comment.id));
  }

  const sharesQuery = query(
    collection(db, "sharedPosts"),
    where("postId", "==", postId)
  );

  const sharesSnapshot = await getDocs(sharesQuery);

  for (const share of sharesSnapshot.docs) {
    await deleteDoc(doc(db, "sharedPosts", share.id));
  }

  // A imagem é apagada antes da publicação, pois a regra de exclusão
  // da imagem consulta o autor da publicação.
  await deletePostImage(postId);

  await deleteDoc(doc(db, "posts", postId));
}

export async function togglePinPost(postId, isPinned) {
  await updateDoc(doc(db, "posts", postId), {
    isPinned: !isPinned
  });
}

// ----------------------------------------
// COMENTÁRIOS
// ----------------------------------------

export async function getPostComments(postId, clubId) {
  const commentsQuery = query(
    collection(db, "comments"),
    where("postId", "==", postId),
    where("clubId", "==", clubId)
  );

  const snapshot = await getDocs(commentsQuery);

  const comments = snapshot.docs.map((document) => ({
    id: document.id,
    ...document.data()
  }));

  const commentsWithNames = await withCurrentAuthorNames(
    comments,
    "authorId",
    "authorName"
  );

  return sortByDate(commentsWithNames);
}

export async function createPostComment(
  postId,
  clubId,
  user,
  content
) {
  const cleanContent = content.trim();

  if (!cleanContent) {
    throw new Error("O comentário não pode estar vazio.");
  }

  const authorName = await getAuthorName(user);

  await addDoc(collection(db, "comments"), {
    postId,
    clubId,
    authorId: user.uid,
    authorName,
    content: cleanContent,
    createdAt: serverTimestamp()
  });
}

export async function deletePostComment(commentId) {
  await deleteDoc(doc(db, "comments", commentId));
}

// ----------------------------------------
// DENÚNCIAS
// ----------------------------------------

export async function reportPost(
  postId,
  clubId,
  user,
  reason,
  details = ""
) {
  if (!reason) {
    throw new Error("Selecione o motivo da denúncia.");
  }

  await addDoc(collection(db, "postReports"), {
    postId,
    clubId,
    reportedBy: user.uid,
    reason,
    details: details.trim(),
    status: "pending",
    createdAt: serverTimestamp()
  });
}

// ----------------------------------------
// BUSCA DE USUÁRIOS
// ----------------------------------------

export async function searchPublicProfiles(searchTerm, currentUserId) {
  const term = searchTerm.trim().toLowerCase();

  if (term.length < 2) {
    return [];
  }

  const snapshot = await getDocs(collection(db, "publicProfiles"));

  return snapshot.docs
    .map((document) => ({
      id: document.id,
      ...document.data()
    }))
    .filter((profile) => {
      if (profile.id === currentUserId) return false;

      const name = (profile.name || "").toLowerCase();
      const username = (profile.username || "").toLowerCase();

      return name.includes(term) || username.includes(term);
    })
    .slice(0, 10);
}

// ----------------------------------------
// COMPARTILHAMENTO
// ----------------------------------------

export async function sharePost(post, sender, recipientId) {
  if (!recipientId) {
    throw new Error("Selecione uma pessoa.");
  }

  if (recipientId === sender.uid) {
    throw new Error("Você não pode compartilhar uma publicação consigo mesmo.");
  }

  const authorName = await getAuthorName(sender);

  const existingQuery = query(
    collection(db, "sharedPosts"),
    where("postId", "==", post.id),
    where("recipientId", "==", recipientId),
    where("senderId", "==", sender.uid)
  );

  const existing = await getDocs(existingQuery);

  if (!existing.empty) {
    throw new Error("Você já compartilhou esta publicação com essa pessoa.");
  }

  await addDoc(collection(db, "sharedPosts"), {
    postId: post.id,
    clubId: post.clubId,
    senderId: sender.uid,
    senderName: authorName,
    recipientId,
    createdAt: serverTimestamp()
  });
}

export async function getSharedPosts(userId) {
  const sharesQuery = query(
    collection(db, "sharedPosts"),
    where("recipientId", "==", userId)
  );

  const snapshot = await getDocs(sharesQuery);

  const shares = snapshot.docs.map((document) => ({
    id: document.id,
    ...document.data()
  }));

  const results = await Promise.all(
    shares.map(async (share) => {
      try {
        const post = await getClubPost(share.postId);

        if (!post) return null;

        return {
          ...share,
          post
        };
      } catch (error) {
        console.error("Não foi possível acessar a publicação compartilhada:", error);
        return null;
      }
    })
  );

  const validResults = await withCurrentAuthorNames(
    results.filter(Boolean),
    "senderId",
    "senderName"
  );

  return validResults.sort((a, b) => {
    const dateA = a.createdAt?.toMillis?.() || 0;
    const dateB = b.createdAt?.toMillis?.() || 0;

    return dateB - dateA;
  });
}

export async function deleteSharedPost(shareId) {
  await deleteDoc(doc(db, "sharedPosts", shareId));
}
