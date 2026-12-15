export type Status = "not_started" | "open" | "closed";

export type Candidate = {
  id: string;
  number: number;
  name: string;
  photo_url: string | null;
  vision_mission: string;
  vote_count: number;
};

export type Voter = {
  id: string;
  house_block: string;
  token_code: string;
  has_voted: boolean;
  voted_at: string | null;
};

export type Dashboard = {
  election: { title: string; status: Status; start_time: string | null; end_time: string | null };
  candidates: Candidate[];
  houses: { house_block: string; has_voted: boolean }[];
};

export const formatToken = (t: string) => `${t.slice(0, 4)}-${t.slice(4)}`;
