<template>
  <div class="query-page">
    <!-- 顶部选项卡 -->
    <div class="tabs">
      <p style="align-content: center">Coz</p>
      <button
          v-for="tab in tabs"
          :key="tab"
          :class="{ active: currentTab === tab }"
          @click="currentTab = tab"
      >
        {{ tab }}
      </button>
    </div>

    <!-- 单个查询 -->
    <div v-if="currentTab === '单个查询'" class="tab-content">
      <h3>单个查询</h3>

      <div class="form-group">
        <label>管理员：</label>
        <select v-model="singleQuery.admin">
          <option v-for="a in admins" :key="a" :value="a">{{ a }}</option>
        </select>
      </div>

      <div class="form-group">
        <label>查询类型：</label>
        <select v-model="singleQuery.queryType">
          <option value="school_name">学校+姓名</option>
          <option value="ecard">E卡号</option>
          <option value="phone">手机号</option>
        </select>
      </div>

      <!-- ✅ 添加学校层级选择（可选） -->
      <div class="form-group" v-if="singleQuery.queryType === 'school_name'">
        <label>学校层级：</label>
        <select v-model="singleQuery.schoolLevel">
          <option value="">自动识别</option>
          <option value="2">初中</option>
          <option value="1">高中</option>
        </select>
        <small class="hint">不确定可选择"自动识别"</small>
      </div>

      <div class="form-group">
        <label>查询内容：</label>
        <input
            v-model="singleQuery.content"
            :placeholder="getPlaceholder()"
            :disabled="loading"
        />
        <small class="hint" v-if="singleQuery.queryType === 'school_name'">
          格式：学校名称,学生姓名
        </small>
      </div>

      <!-- 添加选择学生提示 -->
      <div class="selection-info" v-if="selectedStudent" style="background: #e3f2fd; padding: 10px; margin: 10px 0; border-radius: 4px;">
        <strong>✅ 已选择学生:</strong> {{ selectedStudent.student_name }}
        <span v-if="querySchoolLevel"> ({{ querySchoolLevel }})</span>
        <br>
        <small>
          ID: {{ selectedStudent.user_id || selectedStudent.id }},
          手机: {{ selectedStudent.phone || '无' }},
          E卡: {{ selectedStudent.ecard || selectedStudent.number || '无' }}
        </small>
        <br>
        <small style="color: #1976d2;">
          激活: {{ selectedStudent.begin || '无' }}
        </small>
        <br>
        <small style="color: #d32f2f;">
          到期: {{ selectedStudent.end || '无' }}
        </small>
      </div>
      <div v-else-if="singleResult.length > 0" style="background: #fff3cd; padding: 10px; margin: 10px 0; border-radius: 4px;">
        ⚠️ 请点击选择要重置密码的学生
      </div>

      <div class="btn-group">
        <button @click="handleSingleQuery" :disabled="loading">
          {{ loading ? '查询中...' : '查询' }}
        </button>
        <button @click="handleResetPassword" :disabled="loading || !selectedStudent">
          {{ loading ? '处理中...' : '重置密码' }}
        </button>
        <button @click="resetSingle">清除记录</button>
      </div>

      <div class="result" v-if="singleResult.length">
        <h4>查询结果 ({{ singleResult.length }} 条) <span v-if="querySchoolLevel" style="color: #666; font-size: 14px;">- {{ querySchoolLevel }}</span></h4>
        <div class="student-list">
          <div
              v-for="(student, index) in singleResult"
              :key="index"
              class="student-item"
              :class="{ selected: selectedStudent === student }"
              @click="selectStudent(student)"
          >
            <div class="student-info">
              <strong>{{ student.student_name }}</strong>
              <div>E卡号: {{ student.ecard || student.number || '无' }}</div>
              <div>手机号: {{ student.phone || student.login || '无' }}</div>
              <div>学校: {{ student.school_name || '无' }}</div>
              <div>班级: {{ student.class_name || '无' }}</div>
              <div>状态: {{ student.status || student.is_actived || '无' }}</div>
              <div style="color: #1976d2;">
                <strong>激活时间:</strong> {{ student.begin || '无' }}
              </div>
              <div style="color: #d32f2f;">
                <strong>到期时间:</strong> {{ student.end || '无' }}
              </div>
              <div style="font-size: 12px; color: #999;">用户ID: {{ student.user_id || student.id || '无' }}</div>
            </div>
          </div>
        </div>
      </div>

      <div class="error" v-if="errorMessage">
        ❌ {{ errorMessage }}
      </div>
    </div>

    <!-- 历史查询 -->
    <div v-if="currentTab === '历史查询'" class="tab-content">
      <h3>历史查询记录</h3>

      <div class="history-list" v-if="historyList.length">
        <div
            v-for="(item, index) in historyList"
            :key="index"
            class="history-item"
        >
          <span class="history-time">{{ item.time }}</span>
          <span class="history-type">{{ item.type }}</span>
          <span class="history-content">{{ item.content }}</span>
          <span class="history-result">{{ item.result }}</span>
        </div>
      </div>
      <div v-else class="no-history">
        暂无历史记录
      </div>

      <button @click="clearHistory" :disabled="!historyList.length">清空历史记录</button>
    </div>
  </div>
</template>

<script setup>
import { ref, watch } from 'vue'
import axios from 'axios'

// 使用空字符串，让代理生效
const API_BASE_URL = ''
const api = axios.create({
  baseURL: API_BASE_URL,
  timeout: 30000,
  headers: { 'Content-Type': 'application/json' }
})

const admins = ['徐亚飞', '周展宏']
const tabs = ['单个查询', '历史查询']
const currentTab = ref('单个查询')
const loading = ref(false)
const errorMessage = ref('')
const querySchoolLevel = ref('') // 用于显示查询到的学校层级

// 单个查询
const singleQuery = ref({
  admin: admins[0],
  queryType: 'school_name',
  content: '',
  schoolLevel: '' // 添加学校层级字段
})
const singleResult = ref([])
const selectedStudent = ref(null)

// 历史记录
const historyList = ref(JSON.parse(localStorage.getItem('queryHistory') || '[]'))
watch(historyList, val => {
  localStorage.setItem('queryHistory', JSON.stringify(val))
}, { deep: true })

const getPlaceholder = () => {
  switch(singleQuery.value.queryType) {
    case 'school_name': return '例如：佛山一中,张三'
    case 'ecard': return '输入E卡号'
    case 'phone': return '输入手机号'
    default: return '输入查询内容'
  }
}

const selectStudent = (student) => {
  selectedStudent.value = student
  console.log('已选择学生:', student)
}

async function handleSingleQuery() {
  if (!singleQuery.value.content.trim()) {
    return alert('请输入查询内容')
  }

  loading.value = true
  errorMessage.value = ''
  singleResult.value = []
  selectedStudent.value = null
  querySchoolLevel.value = ''

  try {
    const requestData = {
      query_type: singleQuery.value.queryType,
      query_value: singleQuery.value.content.trim(),
      account: singleQuery.value.admin
    }

    // 只有在明确选择了层级时才传递 school_level
    if (singleQuery.value.schoolLevel) {
      requestData.school_level = singleQuery.value.schoolLevel
    }

    console.log('📤 发送查询请求:', requestData)

    const { data } = await api.post('/api/query', requestData)

    console.log('📥 查询响应:', data)

    if (data.success) {
      singleResult.value = data.data
      querySchoolLevel.value = data.school_level || '' // 保存返回的学校层级

      if (singleResult.value.length === 1) {
        selectedStudent.value = singleResult.value[0]
      }

      historyList.value.unshift({
        time: new Date().toLocaleString(),
        type: '单个查询',
        content: singleQuery.value.content,
        result: `找到 ${data.count} 条记录${data.school_level ? ' (' + data.school_level + ')' : ''}`
      })
    } else {
      errorMessage.value = data.error || '查询失败'
    }
  } catch(err) {
    console.error('❌ 查询错误:', err)
    errorMessage.value = err.response?.data?.error || '查询失败，请检查网络连接'
  } finally {
    loading.value = false
  }
}

async function handleResetPassword() {
  const student = selectedStudent.value
  if (!student) return alert('⚠️ 请先选择要重置密码的学生')

  if (!confirm(`确定要为 ${student.student_name} 重置密码吗？\n学校: ${student.school_name}\n班级: ${student.class_name}`)) return

  loading.value = true
  try {
    const requestData = {
      student_id: student.id || student.user_id,
      account: singleQuery.value.admin
    }

    console.log('📤 发送重置密码请求:', requestData)
    const response = await api.post('/api/reset-password', requestData)
    console.log('📥 重置密码响应:', response.data)

    if (response.data.success) {
      alert(`✅ 密码重置成功！\n学生: ${student.student_name}\n学校: ${student.school_name}`)

      historyList.value.unshift({
        time: new Date().toLocaleString(),
        type: '重置密码',
        content: `${student.student_name} (${student.school_name})`,
        result: '成功'
      })
    } else {
      alert(`❌ 重置失败: ${response.data.message || response.data.error || '未知错误'}`)
    }
  } catch(error) {
    console.error('❌ 重置密码错误:', error)
    alert(`❌ 重置密码失败: ${error.response?.data?.error || error.response?.data?.message || '请检查网络连接'}`)
  } finally {
    loading.value = false
  }
}

// 重置表单
function resetSingle() {
  singleQuery.value.content = ''
  singleQuery.value.schoolLevel = ''
  singleResult.value = []
  selectedStudent.value = null
  errorMessage.value = ''
  querySchoolLevel.value = ''
}

function clearHistory() {
  if(confirm('确定清空所有历史记录吗？')) {
    historyList.value = []
    localStorage.removeItem('queryHistory')
  }
}
</script>

<style scoped>
@import "/src/style.css";
</style>