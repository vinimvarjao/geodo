import { BrowserRouter, Route, Routes } from "react-router";
import { Layout } from "./components/layout";
import { LibraryScreen } from "./features/library/library-screen";
import { ConnectorScreen } from "./features/profile/connector-screen";
import { ReaderScreen } from "./features/reader/reader-screen";
import { ReviewScreen } from "./features/review/review-screen";
import { SyncBootstrap } from "./features/sync/sync-bootstrap";
import { TodayScreen } from "./features/today/today-screen";
import { WeeklyScreen } from "./features/weekly/weekly-screen";
import { CrystallizeScreen, ProfileScreen } from "./routes/screens";

export function App() {
  return (
    <BrowserRouter>
      <SyncBootstrap />
      <Routes>
        <Route path="read/:bookId" element={<ReaderScreen />} />
        <Route element={<Layout />}>
          <Route index element={<TodayScreen />} />
          <Route path="review" element={<ReviewScreen />} />
          <Route path="library" element={<LibraryScreen />} />
          <Route path="crystallize" element={<CrystallizeScreen />} />
          <Route path="profile" element={<ProfileScreen />} />
          <Route path="profile/connector" element={<ConnectorScreen />} />
          <Route path="weekly" element={<WeeklyScreen />} />
        </Route>
      </Routes>
    </BrowserRouter>
  );
}
