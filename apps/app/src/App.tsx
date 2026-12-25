import { BrowserRouter, Route, Routes } from "react-router";
import { Layout } from "./components/layout";
import { ScrollToTop } from "./components/scroll-to-top";
import { ReminderBootstrap } from "./features/habits/reminder-bootstrap";
import { LibraryScreen } from "./features/library/library-screen";
import { AccountScreen } from "./features/profile/account-screen";
import { AppearanceScreen } from "./features/profile/appearance-screen";
import { BadgesScreen } from "./features/profile/badges-screen";
import { ConnectorScreen } from "./features/profile/connector-screen";
import { HabitsScreen } from "./features/profile/habits-screen";
import { ArticleScreen } from "./features/news/article-screen";
import { BubbleScreen } from "./features/news/bubble-screen";
import { SourcesScreen } from "./features/news/sources-screen";
import { VideoScreen } from "./features/news/video-screen";
import { ReaderScreen } from "./features/reader/reader-screen";
import { ReviewScreen } from "./features/review/review-screen";
import { SyncBootstrap } from "./features/sync/sync-bootstrap";
import { TodayScreen } from "./features/today/today-screen";
import { WeeklyScreen } from "./features/weekly/weekly-screen";
import { CrystallizeScreen, ProfileScreen } from "./routes/screens";

export function App() {
  return (
    <BrowserRouter>
      <ScrollToTop />
      <SyncBootstrap />
      <ReminderBootstrap />
      <Routes>
        <Route path="read/:bookId" element={<ReaderScreen />} />
        <Route path="news/:id" element={<ArticleScreen />} />
        <Route path="videos/:id" element={<VideoScreen />} />
        <Route element={<Layout />}>
          <Route index element={<TodayScreen />} />
          <Route path="review" element={<ReviewScreen />} />
          <Route path="library" element={<LibraryScreen />} />
          <Route path="crystallize" element={<CrystallizeScreen />} />
          <Route path="profile" element={<ProfileScreen />} />
          <Route path="profile/account" element={<AccountScreen />} />
          <Route path="profile/habits" element={<HabitsScreen />} />
          <Route path="profile/connector" element={<ConnectorScreen />} />
          <Route path="profile/appearance" element={<AppearanceScreen />} />
          <Route path="profile/badges" element={<BadgesScreen />} />
          <Route path="news/sources" element={<SourcesScreen />} />
          <Route path="news/bubble" element={<BubbleScreen />} />
          <Route path="weekly" element={<WeeklyScreen />} />
        </Route>
      </Routes>
    </BrowserRouter>
  );
}
