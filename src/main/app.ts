import { Const } from '@common/const'
import path from 'path'
import { getMainDir } from '@main/path'

export class AppStuff {

  static calcGameZoomFactor(width: number) {
    return width / Const.GameWidth
  }

  /**
   * assistInGame（統合レイアウト）のウインドウサイズ(GameWidth+AssistWidth 等)を
   * 元の比率を保ったまま、指定した作業領域に収まる最大倍率にするための倍率を返す。
   * 作業領域がベースサイズ(1800x960)より小さい場合は1.0未満（縮小）になる。
   */
  static calcAssistInGameZoomFactor(workAreaWidth: number, workAreaHeight: number): number {
    const baseWidth = Const.GameWidth + Const.AssistWidth
    const baseHeight =
      Const.GameHeight + Const.GameBarHeight + Const.TitleBarHeight + Const.AssistBottomHeight
    return Math.min(workAreaWidth / baseWidth, workAreaHeight / baseHeight)
  }

  static calcFrameRatio(width: number, height: number): number {
    return width / (height - Const.TitleBarHeight)
  }

  static calcFrameHeight(ratio: number, width: number): number {
    return Math.floor(width / ratio) + Const.TitleBarHeight
  }

  static resolveResourcePath(pathParts: string): string {
    return path.join(getMainDir(), '../../resources', pathParts)
  }
}
