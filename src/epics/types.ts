import type { ReaderAction } from "@domain/actions/reader";
import type { RootState } from "@domain/reducers";
import type { PopupRootState } from "@domain/reducers/popup";
export type { PopupRootState } from "@domain/reducers/popup";
import type { Observable } from "rxjs";

export type EpicAction = {
  type: string;
  [key: string]: unknown;
};

type StateStream<State> = {
  value: State;
};

type BaseEpic<State, Action> = (
  action$: Observable<Action>,
  state$: StateStream<State>,
) => Observable<Action>;

export type AppEpic = BaseEpic<RootState, ReaderAction>;

export type PopupEpic = BaseEpic<PopupRootState, EpicAction>;
