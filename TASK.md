# ACI-CN QQ Bot 设计文档
这是一个为ACI-CN项目设计的QQ群聊机器人

## 项目版本号
0.0.1

## 机器人配置项
webui中可配置的配置项
### ACI-CN-RPCN-Public-API 地址（aci_cn_rpcn_public_api_host）
ip或域名，从该地址访问ACI-CN-RPCN-Public-API  
示例：`127.0.0.1` 或 `localhost`
### ACI-CN-RPCN-Public-API 端口（aci_cn_rpcn_public_api_port）
从该端口访问ACI-CN-RPCN-Public-API  
示例：`11111`
### 允许私聊（allowPrivateMessages）
开关，打开时允许从私聊向机器人发送命令  
管理员无视该设置，无论何时都可以私聊机器人  
### 管理员列表（adminList）
在列表内的用户（UserId），可使用权限为管理员的命令  
### 使用群聊列表（allowGroupList）
仅在位于列表内的群聊（GroupId）才可使用机器人命令  

## 机器人命令  
### 命令前缀  
.  
示例：`.帮助`  

---
### 命令列表  
---
### help | 帮助
权限：普通命令  
功能：输出帮助信息  
回复示例：  
```text
[ACI-CN 机器人帮助]
.help | .帮助 - 显示机器人帮助
.room | .房间 - 显示ACI-CN在线人数与房间列表
```
---
### room | 房间
权限：普通命令  
功能：输出ACI-CN的游玩人数和房间列表  
  
访问 `ACI-CN-RPCN-Public-API` 的 `GetRoomList` 接口获取信息  
使用 `communicationID` 为 `NPWR04428_00` 发送请求  
可以在 `ACI-CN-RPCN` 项目的API文档得到相关信息  
当前文档位置：`E:\Games\Emulator\ACI-CN\ACI-CN-RPCN\Docs\ACI-CN-RPCN-Public-API.md` 

回复示例：
```text
ACI-CN 在线人数：{NPWR04428_00的在线人数}
[合作战役]
• [已出击{出击时间}分钟]/[等待加入] {房间当前人数}/{房间最大人数}(+{Bot数量} Bot) [{游戏模式}] 房主：{房主RPCN名称}
[RoomDataExternal]
{RoomDataExternal对象，每个字段一行}
[RoomDataInternal]
{RoomDataInternal对象，每个字段一行}
[特别活动]
同合作战役
[其他]
同合作战役
```
管理员私聊发送指令时才显示 `[RoomDataExternal]` 和 `[RoomDataInternal]`  
房间最大人数在 `RoomDataExternal.roomSearchableIntAttrExternal` 的 `id=81`，为该处数值 % 100  
当 `id=81` 的数值 /（整除）100大于等于1时，Bot数量始终为0
Bot数量 = 8 - 房间最大人数，为0时不显示括号内容  

当所有房间成员的 `RoomDataInternal.memberList[*].teamId` 均未分配（为0）时，房间状态视为等待加入，否则视为已出击  
对局结束重新等待时，不会重置teamId，因此还要额外检测 `RoomDataExternal.flagAttr` 或 `RoomDataInternal.flagAttr`，flag带有0x10000000就视为出击  
出击时间为 当前时间 - `RoomDataInternal.memberList[0].roomMemberBinAttrInternal[0].updateDate`，单位分钟  

玩法大类在 `RoomDataExternal.roomSearchableIntAttrExternal` 的 `id=80`，值和对应模式在下方列表，未知值放在其他，当该大类没有房间时，不显示大类标题  
| 玩法大类 | id=80 值 |
| :---- | :---- |
| 合作战役 | 1 |
| 特别活动 | 11 |

游戏模式在 `RoomDataExternal.roomSearchableIntAttrExternal` 的 `id=83`，值和对应模式在下方列表，未知值设为其他
| 游戏模式 | id=83 值 |
| :---- | :---- |
| 分数团队死斗 | 1 |
| 合作战役 | 2 |
| 舰队攻略战 | 3 |
| 钻圈争夺战 | 4 |

真实 `[RoomDataExternal]` 和 `[RoomDataInternal]` 回复：
```text
[RoomDataExternal]
curMemberNum: 1
flagAttr: 67108864
lobbyId: 0
maxSlot: 16
openPrivateSlotNum: 0
openPublicSlotNum: 15
owner: {"avatarUrl":"https://rpcs3.net/cdn/netplay/DefaultAvatar.png","npId":"Windofxy","onlineName":"Windofxy"}
passwordSlotMask: 9223372036854776000
privateSlotNum: 1
publicSlotNum: 15
roomBinAttrExternal: [{"data":[10,162,10,47,10,162,10,47,14,74,0,0],"id":85},{"data":[],"id":86}]
roomGroup: []
roomId: 2
roomSearchableBinAttrExternal: [{"data":[0,0,4,31,0,0,0,122,0,0,0,101,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0],"id":84}]
roomSearchableIntAttrExternal: [{"id":76,"num":0},{"id":77,"num":1430},{"id":78,"num":1537},{"id":79,"num":1},{"id":80,"num":1},{"id":81,"num":102},{"id":82,"num":1},{"id":83,"num":2}]
serverId: 1
worldId: 65537
[RoomDataInternal]
flagAttr: 67108864
lobbyId: 0
maxSlot: 16
memberList: [{"flagAttr":2147483648,"joinDate":63918136854962710,"memberId":16,"natType":2,"roomGroup":null,"roomMemberBinAttrInternal":[{"data":{"data":[0,192,0,0],"id":89},"updateDate":63918136854962710}],"teamId":0,"userInfo":{"avatarUrl":"https://rpcs3.net/cdn/netplay/DefaultAvatar.png","npId":"Windofxy","onlineName":"Windofxy"}}]
ownerId: 16
passwordSlotMask: 9223372036854776000
roomBinAttrInternal: [{"data":{"data":[],"id":87},"updateDate":63918136854962710,"updateMemberId":16},{"data":{"data":[],"id":88},"updateDate":63918136854962710,"updateMemberId":16}]
roomGroup: []
roomId: 2
serverId: 1
worldId: 65537
```

---