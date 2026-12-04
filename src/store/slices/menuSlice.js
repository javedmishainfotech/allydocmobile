import { createAsyncThunk, createSlice } from '@reduxjs/toolkit';
import * as menuService from '../../services/menuService';
import { logoutUser } from './authSlice';

const initialState = {
  status: 'idle', // idle | loading | succeeded | failed
  items: [], // raw backend menu entries: [{ path, title, icon }]
  error: null,
};

export const fetchMenu = createAsyncThunk('menu/fetch', async (userId, { rejectWithValue }) => {
  const result = await menuService.getAllMenus(userId);
  if (!result.success) {
    return rejectWithValue(result.message || 'Unable to load menu.');
  }
  return Array.isArray(result.data) ? result.data : [];
});

const menuSlice = createSlice({
  name: 'menu',
  initialState,
  reducers: {},
  extraReducers: (builder) => {
    builder
      .addCase(fetchMenu.pending, (state) => {
        state.status = 'loading';
        state.error = null;
      })
      .addCase(fetchMenu.fulfilled, (state, action) => {
        state.status = 'succeeded';
        state.items = action.payload;
      })
      .addCase(fetchMenu.rejected, (state, action) => {
        state.status = 'failed';
        state.error = action.payload || 'Unable to load menu.';
      })
      // Without this, a stale 'succeeded' status (left over from the previous session) survives
      // logout - on the next login RoleNavigator's loading gate (status === 'idle'/'loading')
      // gets skipped, so its Stack.Navigator mounts immediately with the OLD user's menu items,
      // DoctorDashboardPage's mount effect fires and starts navigating before the fresh
      // fetchMenu() (dispatched a moment later) flips status back to 'loading' and unmounts that
      // whole subtree out from under it - orphaning the in-flight navigate() and producing
      // "NAVIGATE action was not handled by any navigator".
      .addCase(logoutUser.fulfilled, () => initialState);
  },
});

export default menuSlice.reducer;
