import { useCallback, useEffect } from "react";
import { useDispatch, useSelector } from "react-redux";
import { fetchArticleById, fetchArticles } from "../features/articles/articlesThunks";
import {
  selectArticleById,
  selectArticleDetailsRequest,
  selectArticleList,
  selectArticlesCacheVersion,
  selectArticlesListRequest,
} from "../features/articles/articlesSelectors";

export function useArticles() {
  const dispatch = useDispatch();
  const version = useSelector(selectArticlesCacheVersion);
  const request = useSelector(selectArticlesListRequest);
  const articles = useSelector(selectArticleList);

  useEffect(() => {
    dispatch(fetchArticles());
  }, [dispatch, version]);

  const refetch = useCallback(() => dispatch(fetchArticles({ force: true })), [dispatch]);
  const hasData = Boolean(request.ids);
  return {
    data: hasData ? articles : undefined,
    fromCache: request.fromCache,
    isPending: !hasData && request.status !== "failed",
    error: request.status === "failed" ? request.error : null,
    refetch,
  };
}

export function useArticle(id) {
  const dispatch = useDispatch();
  const version = useSelector(selectArticlesCacheVersion);
  const request = useSelector((state) => selectArticleDetailsRequest(state, id));
  const article = useSelector((state) => selectArticleById(state, id));

  useEffect(() => {
    dispatch(fetchArticleById({ id }));
  }, [dispatch, id, version]);

  const refetch = useCallback(() => dispatch(fetchArticleById({ id, force: true })), [dispatch, id]);
  // The list only has a summary, so the details are shown once the full article arrived.
  const hasData = Boolean(article?.body);
  return {
    data: hasData ? article : undefined,
    fromCache: request?.fromCache ?? false,
    isPending: !hasData && request?.status !== "failed",
    error: !hasData && request?.status === "failed" ? request.error : null,
    refetch,
  };
}
