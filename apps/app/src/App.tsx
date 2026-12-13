import { BrowserRouter, Route, Routes } from "react-router";
import { Layout } from "./components/layout";
import { CrystallizeScreen, LibraryScreen, ProfileScreen, TodayScreen } from "./routes/screens";

export function App() {
  return (
    <BrowserRouter>
      <Routes>
        <Route element={<Layout />}>
          <Route index element={<TodayScreen />} />
          <Route path="library" element={<LibraryScreen />} />
          <Route path="crystallize" element={<CrystallizeScreen />} />
          <Route path="profile" element={<ProfileScreen />} />
        </Route>
      </Routes>
    </BrowserRouter>
  );
}
