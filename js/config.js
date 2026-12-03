/* =====================================================================
   회원 게시판 연결 설정 (Supabase)
   ---------------------------------------------------------------------
   Supabase 대시보드에서 두 값을 복사해 붙여 넣으세요. (자세한 방법: SETUP-MEMBERS.md)
   - url : Project Settings → Data API → Project URL   (https://xxxx.supabase.co)
   - key : Project Settings → API Keys → Publishable key (sb_publishable_...)

   publishable key 는 홈페이지에 공개되어도 괜찮은 키입니다.
   절대로 secret key(sb_secret_...)나 service_role key 를 여기에 넣지 마세요.

   두 값이 비어 있으면 회원 기능은 꺼지고, 나머지 홈페이지는 그대로 작동합니다.
   ===================================================================== */
window.SUPABASE_CONFIG = {
  url: "https://duywimpbqaaiszujdgbs.supabase.co",
  key: "sb_publishable_PzSrHiSAjqqNpWQq67fWiw_yiX-UVzO"
};
