# Firebase 保存与 Admin 设置

## 如果 Request 提交后「没有保存」

数据要能保存，需要这两步在 **Firebase Console** 里都做好：

### 1. 启用「匿名登录」（否则无法写入）

1. 打开 https://console.firebase.google.com/ → 你的项目
2. 左侧 **Authentication（身份验证）** → **Sign-in method（登录方式）**
3. 找到 **Anonymous（匿名）**，点开
4. 选择 **Enable（启用）**，保存

这样未登录用户也能通过匿名账号提交请求并写入 Firestore。

### 2. 部署 Firestore 规则（否则会报权限错误）

当前规则在项目里的 **firestore.rules**。若从未部署过，Firestore 默认可能禁止写入，所以提交会失败。

**方式 A：用 Firebase CLI 部署**

```bash
firebase deploy --only firestore:rules
```

**方式 B：在网页控制台里粘贴规则**

1. Firebase Console → **Firestore Database** → **Rules（规则）**
2. 把本项目中 **firestore.rules** 文件里的内容全部复制进去
3. 点 **Publish（发布）**

规则里要包含对 **itemRequests** 的 `create` 和 `read` 允许（例如：已登录用户可 create 和 read）。

---

## 饮食限制（Recipes Dietary）要能保存

饮食限制（过敏、素食等）会保存到 Firestore 的 **users/{userId}** 下，和 Request 一样需要：

1. **启用「匿名登录」**（同上）：Authentication → Sign-in method → Anonymous → Enable。  
   这样在 Dietary 页点 Done 时，若未登录会自动匿名登录并写入 Firestore，下次打开会自动带出你选的限制。
2. **部署 Firestore 规则**（同上）：规则里要有 **users** 集合的读写，例如：  
   `match /users/{userId} { allow read, write: if request.auth != null && request.auth.uid == userId; }`  
   见项目里的 **firestore.rules**。

若未启用匿名登录，饮食限制只会保存在当前浏览器的 sessionStorage，关掉浏览器或换设备就没了。

---

# Admin 设置（创建管理员）

## 权限说明

- **普通用户**：只能**添加** item request，可**读取**统计表
- **管理员**：可以**修改/删除** item requests，可管理店铺商品列表

---

## 方法一：在 Firebase Console 里创建 Admin（推荐）

### 1. 打开 Firebase 控制台

1. 打开 https://console.firebase.google.com/
2. 选中项目 **tartanhacks-5c189**（或你的项目名）

### 2. 拿到要设为管理员的用户的 UID

- 打开 **Authentication（身份验证）** → **Users**
- 找到对应用户，复制该用户的 **User UID**（一长串字符）
- 若还没有用户：先在网站用邮箱注册/登录一次，再回到这里就能看到 UID

**或者**：用本项目的 **Admin 页面** 查看并复制自己的 UID（见下方「方法二」）

### 3. 在 Firestore 里添加 admin 文档

1. 左侧菜单点 **Firestore Database**
2. 若还没有 **admins** 集合：点「**+ 开始集合**」，集合 ID 填：`admins`
3. 若已有 **admins**：点进 **admins** 集合
4. 点「**+ 添加文档**」
5. **文档 ID**：粘贴刚才复制的 **User UID**（不要选「自动 ID」）
6. 字段可以留空，或添加一个字段如 `role`，类型 string，值 `admin`
7. 点「**保存**」

完成后，该 UID 对应用户就是管理员，刷新 admin 页面即可删除 item requests 等。

---

## 方法二：在 Admin 页面查看并复制 UID

1. 用要设为管理员的账号在网站**登录**
2. 打开 **admin.html**（Admin 管理页）
3. 在页面里找到「**Admin 设置**」区块，会显示 **你的 UID**
4. 点「**复制 UID**」，然后按上面「方法一」第 3 步，在 Firestore 的 `admins` 集合里新增文档，文档 ID 粘贴这个 UID 并保存

---

## 部署 Firestore 规则

规则在项目里的 `firestore.rules`。部署方式二选一：

**方式 A：命令行**

```bash
firebase deploy --only firestore:rules
```

**方式 B：控制台**

1. Firebase Console → **Firestore Database** → **规则**
2. 把 `firestore.rules` 里的内容粘贴进去并发布
