package ai.opnamt.android.protocol

import org.junit.Assert.assertEquals
import org.junit.Test

class OpnamtProtocolConstantsTest {
  @Test
  fun canvasCommandsUseStableStrings() {
    assertEquals("canvas.present", OpnamtCanvasCommand.Present.rawValue)
    assertEquals("canvas.hide", OpnamtCanvasCommand.Hide.rawValue)
    assertEquals("canvas.navigate", OpnamtCanvasCommand.Navigate.rawValue)
    assertEquals("canvas.eval", OpnamtCanvasCommand.Eval.rawValue)
    assertEquals("canvas.snapshot", OpnamtCanvasCommand.Snapshot.rawValue)
  }

  @Test
  fun a2uiCommandsUseStableStrings() {
    assertEquals("canvas.a2ui.push", OpnamtCanvasA2UICommand.Push.rawValue)
    assertEquals("canvas.a2ui.pushJSONL", OpnamtCanvasA2UICommand.PushJSONL.rawValue)
    assertEquals("canvas.a2ui.reset", OpnamtCanvasA2UICommand.Reset.rawValue)
  }

  @Test
  fun capabilitiesUseStableStrings() {
    assertEquals("canvas", OpnamtCapability.Canvas.rawValue)
    assertEquals("camera", OpnamtCapability.Camera.rawValue)
    assertEquals("screen", OpnamtCapability.Screen.rawValue)
    assertEquals("voiceWake", OpnamtCapability.VoiceWake.rawValue)
  }

  @Test
  fun screenCommandsUseStableStrings() {
    assertEquals("screen.record", OpnamtScreenCommand.Record.rawValue)
  }
}
