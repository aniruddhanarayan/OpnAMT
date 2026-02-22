package ai.opnamt.android.ui

import androidx.compose.runtime.Composable
import ai.opnamt.android.MainViewModel
import ai.opnamt.android.ui.chat.ChatSheetContent

@Composable
fun ChatSheet(viewModel: MainViewModel) {
  ChatSheetContent(viewModel = viewModel)
}
