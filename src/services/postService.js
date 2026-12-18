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
  serverTimestamp,
  runTransaction
} from "firebase/firestore";

import { db } from "../firebase";
import { getPublicProfile } from "./userService";
import { deletePostImage, savePostImage } from "./postImageService";
import { getCycleAreaId, getGeneralAreaId } from "./clubService";
import { createNotification } from "./notificationService";
import {
  buildPollPayload,
  normalizePoll,
  subscribeToClubPost,
  voteOnPoll
} from "./pollService";

export { buildPollPayload, normalizePoll, subscribeToClubPost, voteOnPoll };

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

function getDateValue(value) {
  return value?.toMillis?.() || 0;
}

function sortPosts(posts) {
  return [...posts].sort((a, b) => {
    if (Boolean(a.isPinned) !== Boolean(b.isPinned)) {
      return a.isPinned ? -1 : 1;
    }

    if (Boolean(a.isFeatured) !== Boolean(b.isFeatured)) {
      return a.isFeatured ? -1 : 1;
    }

    if (a.isFeatured && b.isFeatured) {
      const featuredA = getDateValue(a.featuredAt);
      const featuredB = getDateValue(b.featuredAt);

      if (featuredA !== featuredB) {
        return featuredB - featuredA;
      }
    }

    return getDateValue(b.createdAt) - getDateValue(a.createdAt);
  });
}

function sortByDate(items) {
  return [...items].sort((a, b) => {
    return getDateValue(a.createdAt) - getDateValue(b.createdAt);
  });
}

function getPostAreaData(post) {
  const areaType = post.areaType || "general";
  const cycleId = areaType === "cycle" ? post.cycleId : null;

  const areaId =
    post.areaId ||
    (areaType === "cycle"
      ? getCycleAreaId(post.clubId, cycleId)
      : getGeneralAreaId(post.clubId));

  return {
    areaType,
    cycleId,
    areaId
  };
}

function hydratePost(post) {
  if (!post) return null;
  return {
    ...post,
    poll: normalizePoll(post.poll)
  };
}

async function withCurrentAuthorNames(
  items,
  idField,
  nameField,
  photoField = "authorPhotoURL"
) {
  const ids = [...new Set(items.map((item) => item[idField]).filter(Boolean))];

  const profiles = new Map(
    await Promise.all(
      ids.map(async (id) => {
        try {
          const profile = await getPublicProfile(id);
          return [id, profile];
        } catch {
          return [id, null];
        }
      })
    )
  );

  return items.map((item) => {
    const profile = profiles.get(item[idField]);
    const displayName = profile?.username
      ? `@${profile.username.replace(/^@/, "")}`
      : profile?.name || item[nameField];

    return {
      ...item,
      [nameField]: displayName,
      [photoField]: profile?.photoURL || null
    };
  });
}

// ----------------------------------------
// PUBLICAÇÕES
// ----------------------------------------

export async function getClubPosts(
  clubId,
  areaType = "general",
  cycleId = null
) {
  const postsQuery = query(
    collection(db, "posts"),
    where("clubId", "==", clubId)
  );

  const snapshot = await getDocs(postsQuery);

  const posts = snapshot.docs.map((document) =>
    hydratePost({
      id: document.id,
      ...document.data()
    })
  );

  const filteredPosts = posts.filter((post) => {
    const postAreaType = post.areaType || "general";

    if (areaType === "general") {
      return postAreaType === "general";
    }

    if (areaType === "cycle") {
      return postAreaType === "cycle" && post.cycleId === cycleId;
    }

    return false;
  });

  const postsWithNames = await withCurrentAuthorNames(
    filteredPosts,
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

  const post = hydratePost({
    id: snapshot.id,
    ...snapshot.data()
  });

  const [postWithName] = await withCurrentAuthorNames(
    [post],
    "authorId",
    "authorName"
  );

  return postWithName;
}

export async function createClubPost(clubId, user, postData) {
  const title = postData.title?.trim();
  const content = postData.content?.trim();
  const category = postData.category;
  const hasSpoiler = Boolean(postData.hasSpoiler);
  const spoilerDescription = hasSpoiler
    ? postData.spoilerDescription?.trim() || "Conteúdo com spoiler"
    : null;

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

  const areaType = postData.areaType || "general";
  const cycleId = areaType === "cycle" ? postData.cycleId : null;

  if (areaType !== "general" && areaType !== "cycle") {
    throw new Error("Área de publicação inválida.");
  }

  if (areaType === "cycle" && !cycleId) {
    throw new Error("Selecione o ciclo da publicação.");
  }

  let areaId;

  if (areaType === "general") {
    areaId = getGeneralAreaId(clubId);
  } else {
    const cycleSnapshot = await getDoc(doc(db, "cycles", cycleId));

    if (
      !cycleSnapshot.exists() ||
      cycleSnapshot.data().clubId !== clubId
    ) {
      throw new Error("O ciclo selecionado não pertence a este clube.");
    }

    areaId = getCycleAreaId(clubId, cycleId);
  }

  const poll = postData.poll
    ? normalizePoll(postData.poll) || buildPollPayload(postData.poll)
    : null;

  const authorName = await getAuthorName(user);
  const image = postData.image || null;

  const postRef = await addDoc(collection(db, "posts"), {
    clubId,
    areaType,
    cycleId,
    areaId,
    authorId: user.uid,
    authorName,
    title,
    content,
    category,
    tags,
    hasSpoiler,
    spoilerDescription,
    hasImage: Boolean(image),
    poll,
    likesCount: 0,
    isPinned: false,
    isFeatured: false,
    featuredAt: null,
    createdAt: serverTimestamp()
  });

  if (image) {
    await savePostImage(postRef.id, clubId, image);
  }

  return postRef.id;
}

export async function deleteClubPost(postId, clubId) {
  const postRef = doc(db, "posts", postId);
  const postSnapshot = await getDoc(postRef);

  if (!postSnapshot.exists()) {
    throw new Error("Publicação não encontrada.");
  }

  const post = postSnapshot.data();

  if (post.clubId !== clubId) {
    throw new Error("Esta publicação não pertence ao clube informado.");
  }

  const { areaId } = getPostAreaData({
    ...post,
    clubId
  });

  const areaRef = doc(db, "clubAreas", areaId);
  try {
    const areaSnapshot = await getDoc(areaRef);
    if (
      areaSnapshot.exists() &&
      areaSnapshot.data().pinnedPostId === postId
    ) {
      await updateDoc(areaRef, {
        pinnedPostId: null
      });
    }
  } catch (error) {
    console.warn("Aviso ao limpar post fixado da área:", error);
  }

  const collectionsToClean = [
    {
      name: "comments",
      q: query(
        collection(db, "comments"),
        where("postId", "==", postId),
        where("clubId", "==", clubId)
      )
    },
    {
      name: "sharedPosts",
      q: query(collection(db, "sharedPosts"), where("postId", "==", postId))
    },
    {
      name: "postLikes",
      q: query(collection(db, "postLikes"), where("postId", "==", postId))
    }
  ];

  for (const item of collectionsToClean) {
    try {
      const snap = await getDocs(item.q);
      await Promise.all(
        snap.docs.map((d) =>
          deleteDoc(doc(db, item.name, d.id)).catch((err) => {
            console.warn(`Aviso ao apagar item de ${item.name}:`, err);
          })
        )
      );
    } catch (error) {
      console.warn(`Aviso ao consultar ${item.name} para limpeza:`, error);
    }
  }

  try {
    await deletePostImage(postId);
  } catch (error) {
    console.warn("Aviso ao apagar imagem da publicação:", error);
  }

  await deleteDoc(postRef);
}

// ----------------------------------------
// CURTIDAS (LIKES)
// ----------------------------------------

export async function togglePostLike(postId, clubId, userId) {
  if (!userId) {
    throw new Error("Faça login para curtir publicações.");
  }

  const postRef = doc(db, "posts", postId);
  const likeRef = doc(db, "postLikes", `${postId}_${userId}`);

  return runTransaction(db, async (transaction) => {
    const [postSnap, likeSnap] = await Promise.all([
      transaction.get(postRef),
      transaction.get(likeRef)
    ]);

    if (!postSnap.exists()) {
      throw new Error("Publicação não encontrada.");
    }

    const currentLikes = Math.max(0, Number(postSnap.data().likesCount) || 0);

    if (likeSnap.exists()) {
      const nextLikes = Math.max(0, currentLikes - 1);
      transaction.delete(likeRef);
      transaction.update(postRef, { likesCount: nextLikes });
      return { liked: false, likesCount: nextLikes };
    } else {
      const nextLikes = currentLikes + 1;
      transaction.set(likeRef, {
        postId,
        clubId: clubId || postSnap.data().clubId,
        userId,
        createdAt: serverTimestamp()
      });
      transaction.update(postRef, { likesCount: nextLikes });
      return { liked: true, likesCount: nextLikes };
    }
  });
}

export async function hasUserLikedPost(postId, userId) {
  if (!userId || !postId) return false;

  try {
    const likeSnap = await getDoc(doc(db, "postLikes", `${postId}_${userId}`));
    return likeSnap.exists();
  } catch {
    return false;
  }
}

export async function getUserLikedPostIds(userId, postIds = []) {
  if (!userId || !Array.isArray(postIds) || postIds.length === 0) {
    return new Set();
  }

  const uniqueIds = [...new Set(postIds)];
  const checks = await Promise.all(
    uniqueIds.map(async (postId) => {
      const liked = await hasUserLikedPost(postId, userId);
      return liked ? postId : null;
    })
  );

  return new Set(checks.filter(Boolean));
}

export async function togglePinPost(postId, isPinned) {
  const postRef = doc(db, "posts", postId);

  await runTransaction(db, async (transaction) => {
    const postSnapshot = await transaction.get(postRef);

    if (!postSnapshot.exists()) {
      throw new Error("Publicação não encontrada.");
    }

    const post = {
      id: postSnapshot.id,
      ...postSnapshot.data()
    };

    const { areaId } = getPostAreaData(post);
    const areaRef = doc(db, "clubAreas", areaId);
    const areaSnapshot = await transaction.get(areaRef);

    const currentPinnedPostId = areaSnapshot.exists()
      ? areaSnapshot.data().pinnedPostId
      : null;

    if (isPinned) {
      if (
        currentPinnedPostId &&
        currentPinnedPostId !== postId
      ) {
        const previousPostRef = doc(
          db,
          "posts",
          currentPinnedPostId
        );

        const previousPostSnapshot = await transaction.get(
          previousPostRef
        );

        if (previousPostSnapshot.exists()) {
          transaction.update(previousPostRef, {
            isPinned: false
          });
        }
      }

      transaction.update(postRef, {
        isPinned: false
      });

      if (areaSnapshot.exists()) {
        transaction.update(areaRef, {
          pinnedPostId: null
        });
      }
    } else {
      if (
        currentPinnedPostId &&
        currentPinnedPostId !== postId
      ) {
        const previousPostRef = doc(
          db,
          "posts",
          currentPinnedPostId
        );

        const previousPostSnapshot = await transaction.get(
          previousPostRef
        );

        if (previousPostSnapshot.exists()) {
          transaction.update(previousPostRef, {
            isPinned: false
          });
        }
      }

      transaction.update(postRef, {
        isPinned: true
      });

      if (areaSnapshot.exists()) {
        transaction.update(areaRef, {
          pinnedPostId: postId
        });
      } else {
        transaction.set(areaRef, {
          clubId: post.clubId,
          areaType: post.areaType || "general",
          cycleId: post.cycleId || null,
          pinnedPostId: postId,
          createdAt: serverTimestamp()
        });
      }
    }
  });
}

export async function toggleFeaturePost(postId, isFeatured) {
  const postRef = doc(db, "posts", postId);

  await updateDoc(postRef, {
    isFeatured: !isFeatured,
    featuredAt: !isFeatured ? serverTimestamp() : null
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
  content,
  spoilerOptions = {}
) {
  const cleanContent = content.trim();

  if (!cleanContent) {
    throw new Error("O comentário não pode estar vazio.");
  }

  const hasSpoiler = Boolean(spoilerOptions?.hasSpoiler);
  const spoilerDescription = hasSpoiler
    ? spoilerOptions?.spoilerDescription?.trim() || "Conteúdo com spoiler"
    : null;

  const parentCommentId = spoilerOptions?.parentCommentId || null;
  const repliedCommentId = spoilerOptions?.repliedCommentId || null;
  const repliedAuthorId = spoilerOptions?.repliedAuthorId || null;
  const replyToAuthorName = spoilerOptions?.replyToAuthorName || null;

  const authorName = await getAuthorName(user);

  const commentRef = await addDoc(collection(db, "comments"), {
    postId,
    clubId,
    authorId: user.uid,
    authorName,
    content: cleanContent,
    hasSpoiler,
    spoilerDescription,
    parentCommentId,
    repliedCommentId,
    repliedAuthorId,
    replyToAuthorName,
    createdAt: serverTimestamp()
  });

  // Notificações: (1) novo comentário no post ou (2) resposta ao seu comentário
  try {
    const [postSnap, clubSnap] = await Promise.all([
      getDoc(doc(db, "posts", postId)),
      clubId ? getDoc(doc(db, "clubs", clubId)) : Promise.resolve(null)
    ]);

    const postData = postSnap.exists() ? postSnap.data() : null;
    const clubName = clubSnap?.exists() ? clubSnap.data().name || "Clube" : "Clube";
    const postTitle = postData?.title || "Publicação";
    const postLink = `/clube/${clubId || postData?.clubId}/post/${postId}`;

    const isReply = Boolean(parentCommentId || repliedCommentId);

    if (isReply) {
      let targetCommentAuthorId = repliedAuthorId;

      if (!targetCommentAuthorId && (repliedCommentId || parentCommentId)) {
        const refId = repliedCommentId || parentCommentId;
        const parentSnap = await getDoc(doc(db, "comments", refId));
        if (parentSnap.exists()) {
          targetCommentAuthorId = parentSnap.data().authorId || null;
        }
      }

      if (targetCommentAuthorId && targetCommentAuthorId !== user.uid) {
        await createNotification({
          recipientId: targetCommentAuthorId,
          actorId: user.uid,
          actorName: authorName,
          category: "comment_reply",
          title: `${authorName} respondeu ao seu comentário`,
          message: `${authorName} respondeu ao seu comentário em "${postTitle}" (${clubName}).`,
          clubId: clubId || postData?.clubId || null,
          clubName,
          postId,
          postTitle,
          commentId: commentRef.id,
          link: postLink
        });
      }
    } else if (postData?.authorId && postData.authorId !== user.uid) {
      await createNotification({
        recipientId: postData.authorId,
        actorId: user.uid,
        actorName: authorName,
        category: "post_comment",
        title: `Novo comentário em "${postTitle}"`,
        message: `${authorName} comentou na sua publicação em ${clubName}.`,
        clubId: clubId || postData.clubId || null,
        clubName,
        postId,
        postTitle,
        commentId: commentRef.id,
        link: postLink
      });
    }
  } catch (error) {
    console.error("Erro ao criar notificação de comentário/resposta:", error);
  }

  return commentRef.id;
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

  let targetTitle = "";
  let targetPreview = "";
  let targetAuthorName = "";
  let clubName = "Clube";

  try {
    const [postSnap, clubSnap] = await Promise.all([
      getDoc(doc(db, "posts", postId)),
      getDoc(doc(db, "clubs", clubId))
    ]);

    if (postSnap.exists()) {
      const postData = postSnap.data();
      targetTitle = postData.title || "";
      targetPreview = String(postData.content || "").slice(0, 260);
      targetAuthorName = postData.authorName || "";
    }

    if (clubSnap.exists()) {
      clubName = clubSnap.data().name || "Clube";
    }
  } catch (error) {
    console.warn("Aviso ao buscar dados auxiliares da denúncia:", error);
  }

  await addDoc(collection(db, "postReports"), {
    postId,
    clubId,
    reportedBy: user.uid,
    reason,
    details: details.trim(),
    targetTitle,
    targetPreview,
    targetAuthorName,
    status: "pending",
    createdAt: serverTimestamp()
  });

  // Notifica os administradores do clube
  try {
    const adminIds = new Set();

    if (clubId) {
      const clubSnap = await getDoc(doc(db, "clubs", clubId));
      if (clubSnap.exists() && clubSnap.data().creatorId) {
        adminIds.add(clubSnap.data().creatorId);
      }

      const membersSnap = await getDocs(
        query(collection(db, "clubMembers"), where("clubId", "==", clubId))
      );

      membersSnap.docs.forEach((d) => {
        const data = d.data();
        if (data.role === "admin" && data.userId) {
          adminIds.add(data.userId);
        }
      });
    }

    const reporterName = await getAuthorName(user);
    const shortReason = reason.trim();

    await Promise.all(
      [...adminIds].map((adminId) =>
        createNotification({
          recipientId: adminId,
          actorId: user.uid,
          actorName: reporterName,
          category: "admin",
          title: `Nova denúncia em "${clubName}"`,
          message: `${reporterName} denunciou uma publicação por "${shortReason}"${
            targetTitle ? ` (${targetTitle})` : ""
          }.`,
          clubId,
          clubName,
          postId,
          postTitle: targetTitle,
          link: `/clube/${clubId}/gerenciar`
        })
      )
    );
  } catch (error) {
    console.error("Erro ao notificar administradores sobre denúncia:", error);
  }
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
    const dateA = getDateValue(a.createdAt);
    const dateB = getDateValue(b.createdAt);

    return dateB - dateA;
  });
}

export async function deleteSharedPost(shareId) {
  await deleteDoc(doc(db, "sharedPosts", shareId));
}

// ----------------------------------------
// BUSCA DE PUBLICAÇÕES (FEED / BUSCA GLOBAL)
// ----------------------------------------

export async function searchAccessiblePosts(
  searchTerm = "",
  allowedClubs = [],
  limitCount = 20
) {
  const clubMap = new Map(
    (allowedClubs || []).map((club) => [club.id, club])
  );

  if (clubMap.size === 0) {
    return [];
  }

  const snapshot = await getDocs(collection(db, "posts"));
  const term = String(searchTerm || "").trim().toLowerCase();

  const matches = snapshot.docs
    .map((document) =>
      hydratePost({
        id: document.id,
        ...document.data()
      })
    )
    .filter((post) => {
      const club = clubMap.get(post.clubId);
      if (!club) return false;

      if (!term) return true;

      const title = (post.title || "").toLowerCase();
      const content = (post.content || "").toLowerCase();
      const authorName = (post.authorName || "").toLowerCase();
      const category = (post.category || "").toLowerCase();
      const clubName = (club.name || "").toLowerCase();
      const tags = Array.isArray(post.tags)
        ? post.tags.join(" ").toLowerCase()
        : "";

      return (
        title.includes(term) ||
        content.includes(term) ||
        authorName.includes(term) ||
        category.includes(term) ||
        clubName.includes(term) ||
        tags.includes(term)
      );
    })
    .map((post) => {
      const club = clubMap.get(post.clubId);
      return {
        ...post,
        clubName: club?.name || "Clube",
        clubVisibility: club?.visibility || "public"
      };
    });

  matches.sort((a, b) => getDateValue(b.createdAt) - getDateValue(a.createdAt));

  return matches.slice(0, limitCount);
}

export async function getAllClubPosts(clubId) {
  const postsQuery = query(
    collection(db, "posts"),
    where("clubId", "==", clubId)
  );

  const snapshot = await getDocs(postsQuery);

  const posts = snapshot.docs.map((document) =>
    hydratePost({
      id: document.id,
      ...document.data()
    })
  );

  return sortPosts(posts);
}