# AI Feature Delivery Plan

Muc tieu: moi AI coding session chi lam mot don vi chuc nang ro rang, co spec truoc, code sau, test xanh moi sang viec tiep theo. File nay la checklist bat buoc de tranh AI code sai route, smoke hinh thuc, thieu cleanup, hoac lam nhieu thu cung luc.

## Nguyen tac bat buoc

- Khong code tinh nang moi khi chua doc file lien quan: `package.json`, route/controller/service/schema/module, frontend API client neu co, docs hien co cua domain.
- Moi task phai co file audit/plan/report trong `docs/` truoc khi hoan tat.
- Moi task chi duoc coi la xong khi co it nhat: unit/service test xanh, API/controller test neu co route, smoke script khop API that, typecheck xanh.
- Khong dua endpoint vao smoke neu backend chua co route that.
- Khong de smoke pass bang cach chap nhan qua rong status `200|400|404` neu khong co ly do ro.
- Khong tiep tuc task tiep theo neu task hien tai con fail test, fail smoke, hoac co route mismatch.
- Neu can seed/admin data, phai ghi ro seed source, cleanup, va nguy co conflict.
- Neu dung register/login trong smoke, phai flush auth rate limit truoc moi suite hoac dung fixture user rieng.
- Neu feature chua co backend that, danh dau `NOT_IMPLEMENTED`, khong map tam sang feature khac.
- Moi thay doi route/API phai cap nhat dong bo: backend controller, frontend API client, smoke script, docs API.

## Thu muc tai lieu can tao cho moi task

Moi task tao mot folder:

```text
docs/tasks/YYYY-MM-DD-<feature-key>/
  00-brief.md
  01-contract-audit.md
  02-implementation-plan.md
  03-test-plan.md
  04-smoke-report.md
  05-final-report.md
```

Neu task la bugfix nho, van tao it nhat:

```text
docs/tasks/YYYY-MM-DD-<feature-key>/final-report.md
```

## Mau trang thai task

Dung status co dinh:

- `TODO`: chua lam.
- `AUDITING`: dang doc code/docs/API.
- `PLANNED`: da co contract va plan.
- `CODING`: dang sua code.
- `TESTING`: dang chay test/smoke.
- `BLOCKED`: bi chan boi env, data, thieu spec, hoac dependency.
- `DONE`: test xanh va report xong.
- `DEFERRED`: co y thuc hoan lai, co ly do.

## Quy trinh tung task

### Gate 0: Tao brief

Tao `00-brief.md` gom:

- Ten task.
- Muc tieu user-facing.
- Out of scope.
- File/domain lien quan du kien.
- Rủi ro co the gay loi.
- Definition of Done.

Khong code truoc khi brief co DoD.

### Gate 1: Audit contract that

Tao `01-contract-audit.md` gom:

- Backend module/controller/service/schema lien quan.
- Frontend API client/view/store lien quan.
- API route that dang ton tai.
- API route smoke/test dang goi.
- Auth requirement.
- Feature flag/rate limit lien quan.
- Seed data can co.
- Cleanup can co.
- Cac mismatch phat hien.

Neu route chua ton tai, dung lai va quyet dinh:

- implement route that,
- sua smoke/frontend theo route that,
- hoac danh dau feature chua implement.

### Gate 2: Implementation plan

Tao `02-implementation-plan.md` gom cac buoc nho, moi buoc co file du kien sua:

```text
1. Backend schema/service
   - Files:
   - Expected behavior:
   - Tests:

2. Controller/API
   - Files:
   - Routes:
   - Auth:
   - Tests:

3. Frontend integration
   - Files:
   - UI states:
   - Tests:

4. Smoke
   - Script:
   - Positive path:
   - Negative path:
   - Cleanup/rate limit:
```

Khong bat dau code neu plan van con “TBD” o route, auth, data, hoac expected response.

### Gate 3: Code theo lat cat nho

Thu tu uu tien:

1. Shared contract/types/balance helpers.
2. DB schema/migration neu can.
3. Backend service.
4. Controller/API.
5. Backend tests.
6. Frontend API client/store.
7. UI.
8. Frontend tests.
9. Smoke script.
10. Docs/report.

Sau moi lat cat lon, chay test lien quan truoc khi sua tiep.

### Gate 4: Test bat buoc

Toi thieu:

```powershell
corepack pnpm --filter @xuantoi/shared build
corepack pnpm --filter @xuantoi/api prisma:generate
corepack pnpm --filter @xuantoi/api typecheck
corepack pnpm --filter @xuantoi/api test -- <target-test-path>
```

Neu co frontend:

```powershell
corepack pnpm --filter @xuantoi/web typecheck
corepack pnpm --filter @xuantoi/web test -- <target-test-path>
```

Neu co smoke:

```powershell
corepack pnpm smoke:flush-rate-limits
corepack pnpm smoke:<feature>
```

Neu can full subset:

```powershell
corepack pnpm smoke:all --only=<feature1>,<feature2>
```

Chi khi tat ca target test xanh moi cap nhat status `DONE`.

### Gate 5: Smoke report

Tao `04-smoke-report.md` gom:

- Command da chay.
- Env da dung: API base, DB, Redis.
- Ket qua pass/fail.
- Neu fail: status/body/log ngan gon.
- Data de lai trong DB.
- Cleanup da lam hoac chua lam.
- Cac risk con lai.

### Gate 6: Final report

Tao `05-final-report.md` gom:

- Summary thay doi.
- File da sua.
- API routes.
- Tests da chay.
- Manual QA nen lam.
- Viec chua lam/khong lam.

## Checklist cho AI truoc khi code

AI phai tra loi duoc cac cau hoi nay trong audit:

- Backend route that la gi?
- Frontend dang goi route nao?
- Smoke dang goi route nao?
- Auth/cookie/token co dung pattern hien tai khong?
- Feature co can seed data khong?
- Neu dung user moi, co cham rate limit khong?
- Test co cleanup DB khong?
- Positive path va negative path la gi?
- Response shape expected la gi?
- Co feature flag nao co the tra `503 FEATURE_DISABLED` khong?
- Co daily/weekly cap nao gay flake khong?
- Co concurrency/idempotency guard nao can test khong?

## Mau prompt giao task cho AI

Dung prompt nay khi bat dau mot task:

```text
Ban la senior fullstack engineer + QA cho Xuan Toi.

Nhiem vu: <ten task>.

Bat buoc:
- Doc docs/AI_FEATURE_DELIVERY_PLAN.md.
- Tao docs/tasks/YYYY-MM-DD-<feature-key>/00-brief.md den 03-test-plan.md truoc khi code.
- Chi code task nay, khong refactor ngoai scope.
- Doc backend controller/service/schema/module va frontend API/view neu co.
- Doi chieu smoke voi API that.
- Sau moi buoc code, chay test lien quan.
- Neu test fail, sua den khi xanh moi sang buoc tiep.
- Khi xong tao 04-smoke-report.md va 05-final-report.md.

Definition of Done:
- Typecheck xanh.
- Unit/controller/service test xanh.
- Smoke script khop API that va pass.
- Report docs da cap nhat.
```

## Roadmap de xuat tiep theo

### Phase A: Lam sach he thong smoke

Muc tieu: smoke la tin hieu that, khong pass gia, khong fail vi env/rate limit.

Tasks:

1. `smoke-runner-hardening`
   - Dam bao `smoke-all` flush auth rate limit truoc moi suite.
   - Them summary route/API base.
   - Neu suite `NOT_IMPLEMENTED`, co option exclude mac dinh hoac mark opt-in.
   - Tests: `node --check scripts/smoke-all.mjs`, smoke subset.

2. `smoke-cleanup-policy`
   - Thiet ke cleanup cho smoke users/characters hoac prefix cleanup.
   - Khong xoa data ngoai prefix `smoke-*`.
   - Docs: cleanup policy trong `docs/QA_REGRESSION_CHECKLIST.md`.

3. `guild-decision`
   - Quyet dinh `Guild` la feature rieng hay alias cua `Sect`.
   - Neu chua lam: dua `guild` vao opt-in hoac remove khoi default `smoke-all`.
   - Khong de full smoke fail vi feature chua implement ma khong co chu thich.

### Phase B: Positive path cho 7 feature da co backend

Lam tung task, test xanh moi sang task sau:

1. `pet-positive-smoke`
   - Admin grant pet/box ticket.
   - Test collection, equip, feed/evolve negative/positive neu data du.
   - Risk: can admin auth/seed item.

2. `arena-positive-smoke`
   - Tao 2 users/characters.
   - Lay opponent hoac dung defender id.
   - Create match, verify history + profile rating/counter.

3. `homestead-positive-smoke`
   - Plant crop voi slot hop le.
   - Neu time gate dai, dung test-only crop/seed hoac service test thay smoke.
   - Verify harvest grants inventory/item ledger.

4. `roguelike-positive-smoke`
   - Start realm dau tien.
   - Choose one node.
   - Abandon hoac claim khi eligible.
   - Verify current run state.

5. `sect-positive-smoke`
   - Test list/create/join/leave/contribute.
   - Neu onboard da co sect mac dinh, can flow user khong sect hoac route leave truoc.

6. `trade-positive-smoke`
   - Seller co item, post listing.
   - Buyer co linh thach, buy.
   - Verify seller/buyer inventory/currency/listing status.

7. `mission-positive-smoke`
   - Tao progress bang action co san hoac admin seed.
   - Claim mission ready.
   - Verify reward ledger/currency.

### Phase C: Manual QA + frontend parity

1. Tao `docs/tasks/YYYY-MM-DD-manual-qa-7-features/`.
2. Test tay cac route:
   - `/pets`
   - `/arena`
   - `/homestead`
   - `/roguelike`
   - `/sect`
   - `/market`
   - `/missions`
3. Ghi screenshot/loi vao report.
4. Moi loi UI tao task rieng, khong sua chung mot PR lon.

### Phase D: Feature moi chi sau khi nen xanh

Dieu kien bat dau feature moi:

- 7 feature smoke pass.
- Guild da co quyet dinh.
- Targeted API tests pass.
- Frontend typecheck pass neu co sua UI.
- Docs task cua cac viec truoc da co final report.

## Command baseline cho moi ngay lam viec

```powershell
docker compose -f infra/docker-compose.dev.yml up -d
$env:DATABASE_URL='postgresql://mtt:mtt@localhost:5432/mtt'
$env:REDIS_URL='redis://localhost:6379'
corepack pnpm --filter @xuantoi/shared build
corepack pnpm --filter @xuantoi/api prisma:generate
corepack pnpm --filter @xuantoi/api exec prisma migrate deploy
corepack pnpm --filter @xuantoi/api typecheck
corepack pnpm smoke:flush-rate-limits
```

## Tieu chuan report cuoi moi task

Final response cua AI phai co:

- Status: `DONE`, `BLOCKED`, hoac `PARTIAL`.
- File da sua.
- Tests/smoke da chay va ket qua.
- Route/API bi anh huong.
- Manual QA tiep theo.
- Viec khong lam.

Khong duoc noi "xong" neu chua co command test xanh hoac ly do blocked ro rang.
