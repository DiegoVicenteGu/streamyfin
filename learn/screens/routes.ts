// Routes of the learning screens, under the More tab.
export const WORDS_ROUTE = "/(auth)/(tabs)/(more)/words";
export const REVIEW_ROUTE = "/(auth)/(tabs)/(more)/words/review";
export const wordRoute = (id: number) => `${WORDS_ROUTE}/${id}`;
