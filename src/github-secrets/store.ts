import { create } from "zustand";
import { persist } from "zustand/middleware";

interface GithubRepoStore {
  owner: string;
  repo: string;
  owners: string[];
  repos: string[];
  setOwner: (owner: string) => void;
  setRepo: (repo: string) => void;
  addOwner: (owner: string) => void;
  addRepo: (repo: string) => void;
  clear: () => void;
}

export const useGithubRepoStore = create<GithubRepoStore>()(
  persist(
    (set, get) => ({
      owner: "",
      repo: "",
      owners: [],
      repos: [],
      setOwner: (owner: string) => {
        set({ owner });
        if (owner && !get().owners.includes(owner)) {
          set({ owners: [owner, ...get().owners].slice(0, 20) });
        }
      },
      setRepo: (repo: string) => {
        set({ repo });
        if (repo && !get().repos.includes(repo)) {
          set({ repos: [repo, ...get().repos].slice(0, 50) });
        }
      },
      addOwner: (owner: string) => {
        if (owner && !get().owners.includes(owner)) {
          set({ owners: [owner, ...get().owners].slice(0, 20) });
        }
      },
      addRepo: (repo: string) => {
        if (repo && !get().repos.includes(repo)) {
          set({ repos: [repo, ...get().repos].slice(0, 50) });
        }
      },
      clear: () => set({ owner: "", repo: "", owners: [], repos: [] }),
    }),
    {
      name: "github-secrets-storage",
    }
  )
);
